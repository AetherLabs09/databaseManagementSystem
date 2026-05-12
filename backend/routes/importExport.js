const express = require('express');
const router = express.Router();
const dbConnections = require('../utils/dbConnections');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const xlsx = require('xlsx');

const dbDir = path.join(__dirname, '..', '..', 'db');
const uploadDir = path.join(dbDir, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({ dest: uploadDir });

router.get('/export/excel/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        await dbConnections.connect(connectionId);
        
        const result = await dbConnections.executeQuery(connectionId, `SELECT * FROM \`${tableName}\``);
        const schema = await dbConnections.getTableSchema(connectionId, tableName);
        
        const worksheetData = [schema.map(s => s.name)];
        result.rows.forEach(row => {
            worksheetData.push(schema.map(s => row[s.name]));
        });
        
        const workbook = xlsx.utils.book_new();
        const worksheet = xlsx.utils.aoa_to_sheet(worksheetData);
        xlsx.utils.book_append_sheet(workbook, worksheet, tableName);
        
        const filePath = path.join(uploadDir, `${tableName}_${Date.now()}.xlsx`);
        xlsx.writeFile(workbook, filePath);
        
        res.download(filePath, `${tableName}.xlsx`, () => {
            fs.unlinkSync(filePath);
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/export/csv/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        await dbConnections.connect(connectionId);
        
        const result = await dbConnections.executeQuery(connectionId, `SELECT * FROM \`${tableName}\``);
        const schema = await dbConnections.getTableSchema(connectionId, tableName);
        
        let csv = schema.map(s => s.name).join(',') + '\n';
        result.rows.forEach(row => {
            csv += schema.map(s => {
                const val = row[s.name];
                if (val === null || val === undefined) return '';
                if (typeof val === 'string' && (val.includes(',') || val.includes('"') || val.includes('\n'))) {
                    return `"${val.replace(/"/g, '""')}"`;
                }
                return val;
            }).join(',') + '\n';
        });
        
        const filePath = path.join(uploadDir, `${tableName}_${Date.now()}.csv`);
        fs.writeFileSync(filePath, csv, 'utf-8');
        
        res.download(filePath, `${tableName}.csv`, () => {
            fs.unlinkSync(filePath);
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/export/sql/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        await dbConnections.connect(connectionId);
        
        const conn = dbConnections.getActiveConnection(connectionId);
        let sqlScript = '';
        
        if (conn.type === 'sqlite') {
            const schemaResult = conn.db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name=?`).get(tableName);
            if (schemaResult) {
                sqlScript += `-- Table: ${tableName}\n`;
                sqlScript += schemaResult.sql + ';\n\n';
            }
        }
        
        const result = await dbConnections.executeQuery(connectionId, `SELECT * FROM \`${tableName}\``);
        const schema = await dbConnections.getTableSchema(connectionId, tableName);
        
        sqlScript += `-- Data for ${tableName}\n`;
        result.rows.forEach(row => {
            const columns = schema.map(s => `\`${s.name}\``).join(', ');
            const values = schema.map(s => {
                const val = row[s.name];
                if (val === null || val === undefined) return 'NULL';
                if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
                return val;
            }).join(', ');
            sqlScript += `INSERT INTO \`${tableName}\` (${columns}) VALUES (${values});\n`;
        });
        
        const filePath = path.join(uploadDir, `${tableName}_${Date.now()}.sql`);
        fs.writeFileSync(filePath, sqlScript, 'utf-8');
        
        res.download(filePath, `${tableName}.sql`, () => {
            fs.unlinkSync(filePath);
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/import/excel/:connectionId/:tableName', upload.single('file'), async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        await dbConnections.connect(connectionId);
        
        const workbook = xlsx.readFile(req.file.path);
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const data = xlsx.utils.sheet_to_json(worksheet);
        
        const schema = await dbConnections.getTableSchema(connectionId, tableName);
        
        let insertCount = 0;
        for (const row of data) {
            const insertData = {};
            schema.forEach(col => {
                if (row[col.name] !== undefined) {
                    insertData[col.name] = row[col.name];
                }
            });
            
            if (Object.keys(insertData).length > 0) {
                const columns = Object.keys(insertData).map(c => `\`${c}\``).join(', ');
                const values = Object.values(insertData);
                const placeholders = values.map(() => '?').join(', ');
                const sql = `INSERT INTO \`${tableName}\` (${columns}) VALUES (${placeholders})`;
                await dbConnections.executeQuery(connectionId, sql, values);
                insertCount++;
            }
        }
        
        fs.unlinkSync(req.file.path);
        res.json({ success: true, message: `成功导入 ${insertCount} 条数据` });
    } catch (err) {
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: err.message });
    }
});

router.post('/import/csv/:connectionId/:tableName', upload.single('file'), async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        await dbConnections.connect(connectionId);
        
        const csvContent = fs.readFileSync(req.file.path, 'utf-8');
        const lines = csvContent.split('\n').filter(line => line.trim());
        const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
        
        const schema = await dbConnections.getTableSchema(connectionId, tableName);
        
        let insertCount = 0;
        for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',');
            const insertData = {};
            headers.forEach((header, index) => {
                if (schema.find(s => s.name === header)) {
                    let val = values[index] ? values[index].trim().replace(/^"|"$/g, '') : null;
                    if (val === 'NULL' || val === '') val = null;
                    insertData[header] = val;
                }
            });
            
            if (Object.keys(insertData).length > 0) {
                const columns = Object.keys(insertData).map(c => `\`${c}\``).join(', ');
                const vals = Object.values(insertData);
                const placeholders = vals.map(() => '?').join(', ');
                const sql = `INSERT INTO \`${tableName}\` (${columns}) VALUES (${placeholders})`;
                await dbConnections.executeQuery(connectionId, sql, vals);
                insertCount++;
            }
        }
        
        fs.unlinkSync(req.file.path);
        res.json({ success: true, message: `成功导入 ${insertCount} 条数据` });
    } catch (err) {
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: err.message });
    }
});

router.post('/import/sql/:connectionId', upload.single('file'), async (req, res) => {
    try {
        const { connectionId } = req.params;
        await dbConnections.connect(connectionId);
        
        const sqlContent = fs.readFileSync(req.file.path, 'utf-8');
        const statements = sqlContent.split(';').filter(s => s.trim());
        
        let executeCount = 0;
        for (const statement of statements) {
            const trimmedSql = statement.trim();
            if (trimmedSql && !trimmedSql.startsWith('--')) {
                try {
                    await dbConnections.executeQuery(connectionId, trimmedSql);
                    executeCount++;
                } catch (e) {
                    console.error('SQL执行错误:', e.message);
                }
            }
        }
        
        fs.unlinkSync(req.file.path);
        res.json({ success: true, message: `成功执行 ${executeCount} 条SQL语句` });
    } catch (err) {
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
