const express = require('express');
const router = express.Router();
const dbConnections = require('../utils/dbConnections');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dbDir = path.join(__dirname, '..', '..', 'db');
const backupDir = path.join(dbDir, 'backups');
if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
}

router.post('/create/:connectionId', async (req, res) => {
    try {
        const { connectionId } = req.params;
        const { tableName, type = 'full' } = req.body;
        
        const config = dbConnections.getConnectionConfig(connectionId);
        if (!config) throw new Error('连接配置不存在');
        
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        let backupFileName;
        
        if (type === 'table' && tableName) {
            backupFileName = `${config.name}_${tableName}_${timestamp}.db`;
            await dbConnections.connect(connectionId);
            
            const conn = dbConnections.getActiveConnection(connectionId);
            if (!conn || conn.type !== 'sqlite') throw new Error('只支持SQLite备份');
            
            const result = await dbConnections.executeQuery(connectionId, `SELECT * FROM \`${tableName}\``);
            const schema = await dbConnections.getTableSchema(connectionId, tableName);
            
            const backupPath = path.join(backupDir, backupFileName);
            const backupDb = new Database(backupPath);
            
            const columnDefs = schema.map(col => {
                let def = `\`${col.name}\` ${col.type}`;
                if (col.primaryKey) def += ' PRIMARY KEY';
                if (col.autoIncrement) def += ' AUTOINCREMENT';
                if (col.notNull) def += ' NOT NULL';
                return def;
            }).join(', ');
            
            backupDb.exec(`CREATE TABLE \`${tableName}\` (${columnDefs})`);
            
            for (const row of result.rows) {
                const columns = schema.map(s => `\`${s.name}\``).join(', ');
                const values = schema.map(s => row[s.name]);
                const placeholders = values.map(() => '?').join(', ');
                backupDb.prepare(`INSERT INTO \`${tableName}\` (${columns}) VALUES (${placeholders})`).run(...values);
            }
            
            backupDb.close();
        } else {
            backupFileName = `${config.name}_${timestamp}.db`;
            const sourcePath = config.filePath || path.join(dbDir, config.name + '.db');
            const backupPath = path.join(backupDir, backupFileName);
            
            if (!fs.existsSync(sourcePath)) throw new Error('源数据库文件不存在');
            fs.copyFileSync(sourcePath, backupPath);
        }
        
        const backupInfo = {
            id: Date.now().toString(),
            fileName: backupFileName,
            type,
            tableName: tableName || null,
            connectionId,
            connectionName: config.name,
            size: fs.statSync(path.join(backupDir, backupFileName)).size,
            createdAt: new Date().toISOString()
        };
        
        const backupListFile = path.join(backupDir, 'backup_list.json');
        let backupList = [];
        if (fs.existsSync(backupListFile)) {
            backupList = JSON.parse(fs.readFileSync(backupListFile, 'utf-8'));
        }
        backupList.push(backupInfo);
        fs.writeFileSync(backupListFile, JSON.stringify(backupList, null, 2));
        
        res.json({ success: true, message: '备份创建成功', backup: backupInfo });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/list', (req, res) => {
    try {
        const backupListFile = path.join(backupDir, 'backup_list.json');
        if (fs.existsSync(backupListFile)) {
            const backupList = JSON.parse(fs.readFileSync(backupListFile, 'utf-8'));
            res.json(backupList);
        } else {
            res.json([]);
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/delete/:id', (req, res) => {
    try {
        const { id } = req.params;
        const backupListFile = path.join(backupDir, 'backup_list.json');
        let backupList = [];
        if (fs.existsSync(backupListFile)) {
            backupList = JSON.parse(fs.readFileSync(backupListFile, 'utf-8'));
        }
        
        const backup = backupList.find(b => b.id === id);
        if (!backup) {
            return res.status(404).json({ error: '备份不存在' });
        }
        
        const backupPath = path.join(backupDir, backup.fileName);
        if (fs.existsSync(backupPath)) {
            fs.unlinkSync(backupPath);
        }
        
        backupList = backupList.filter(b => b.id !== id);
        fs.writeFileSync(backupListFile, JSON.stringify(backupList, null, 2));
        
        res.json({ success: true, message: '备份删除成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/restore/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const backupListFile = path.join(backupDir, 'backup_list.json');
        let backupList = [];
        if (fs.existsSync(backupListFile)) {
            backupList = JSON.parse(fs.readFileSync(backupListFile, 'utf-8'));
        }
        
        const backup = backupList.find(b => b.id === id);
        if (!backup) {
            return res.status(404).json({ error: '备份不存在' });
        }
        
        const backupPath = path.join(backupDir, backup.fileName);
        if (!fs.existsSync(backupPath)) {
            return res.status(404).json({ error: '备份文件不存在' });
        }
        
        const config = dbConnections.getConnectionConfig(backup.connectionId);
        if (!config) throw new Error('原连接配置不存在');
        
        const targetPath = config.filePath || path.join(dbDir, config.name + '.db');
        
        dbConnections.closeConnection(backup.connectionId);
        
        if (backup.type === 'full') {
            fs.copyFileSync(backupPath, targetPath);
        } else {
            await dbConnections.connect(backup.connectionId);
            const conn = dbConnections.getActiveConnection(backup.connectionId);
            
            if (conn.type === 'sqlite') {
                await dbConnections.executeQuery(backup.connectionId, `DROP TABLE IF EXISTS \`${backup.tableName}\``);
                
                const backupDb = new Database(backupPath);
                const schemaResult = backupDb.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name=?`).get(backup.tableName);
                
                if (schemaResult) {
                    conn.db.exec(schemaResult.sql);
                    const data = backupDb.prepare(`SELECT * FROM \`${backup.tableName}\``).all();
                    const schema = await dbConnections.getTableSchema(backup.connectionId, backup.tableName);
                    
                    for (const row of data) {
                        const columns = schema.map(s => `\`${s.name}\``).join(', ');
                        const values = schema.map(s => row[s.name]);
                        const placeholders = values.map(() => '?').join(', ');
                        conn.db.prepare(`INSERT INTO \`${backup.tableName}\` (${columns}) VALUES (${placeholders})`).run(...values);
                    }
                }
                backupDb.close();
            }
        }
        
        res.json({ success: true, message: '数据恢复成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/download/:id', (req, res) => {
    try {
        const { id } = req.params;
        const backupListFile = path.join(backupDir, 'backup_list.json');
        let backupList = [];
        if (fs.existsSync(backupListFile)) {
            backupList = JSON.parse(fs.readFileSync(backupListFile, 'utf-8'));
        }
        
        const backup = backupList.find(b => b.id === id);
        if (!backup) {
            return res.status(404).json({ error: '备份不存在' });
        }
        
        const backupPath = path.join(backupDir, backup.fileName);
        if (!fs.existsSync(backupPath)) {
            return res.status(404).json({ error: '备份文件不存在' });
        }
        
        res.download(backupPath, backup.fileName);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
