const express = require('express');
const router = express.Router();
const dbConnections = require('../utils/dbConnections');

router.post('/compare', async (req, res) => {
    try {
        const { connectionId, table1, table2 } = req.body;
        await dbConnections.connect(connectionId);
        
        const schema1 = await dbConnections.getTableSchema(connectionId, table1);
        const schema2 = await dbConnections.getTableSchema(connectionId, table2);
        
        const diff = {
            table1: { name: table1, columns: schema1 },
            table2: { name: table2, columns: schema2 },
            onlyInTable1: [],
            onlyInTable2: [],
            different: [],
            same: []
        };
        
        const map1 = new Map(schema1.map(s => [s.name, s]));
        const map2 = new Map(schema2.map(s => [s.name, s]));
        
        for (const col of schema1) {
            if (!map2.has(col.name)) {
                diff.onlyInTable1.push(col);
            } else {
                const col2 = map2.get(col.name);
                if (col.type !== col2.type || col.notNull !== col2.notNull || col.primaryKey !== col2.primaryKey) {
                    diff.different.push({ name: col.name, table1: col, table2: col2 });
                } else {
                    diff.same.push(col);
                }
            }
        }
        
        for (const col of schema2) {
            if (!map1.has(col.name)) {
                diff.onlyInTable2.push(col);
            }
        }
        
        res.json(diff);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/sync', async (req, res) => {
    try {
        const { connectionId, sourceTable, targetTable, action } = req.body;
        await dbConnections.connect(connectionId);
        
        const sourceSchema = await dbConnections.getTableSchema(connectionId, sourceTable);
        const targetSchema = await dbConnections.getTableSchema(connectionId, targetTable);
        
        const targetMap = new Map(targetSchema.map(s => [s.name, s]));
        const sourceMap = new Map(sourceSchema.map(s => [s.name, s]));
        
        const results = [];
        
        if (action === 'addMissing' || action === 'fullSync') {
            for (const col of sourceSchema) {
                if (!targetMap.has(col.name)) {
                    try {
                        let def = `\`${col.name}\` ${col.type}`;
                        if (col.notNull) def += ' NOT NULL';
                        if (col.defaultValue !== null && col.defaultValue !== undefined) {
                            def += ` DEFAULT '${col.defaultValue}'`;
                        }
                        const sql = `ALTER TABLE \`${targetTable}\` ADD COLUMN ${def}`;
                        await dbConnections.executeQuery(connectionId, sql);
                        results.push({ action: 'add', column: col.name, success: true });
                    } catch (err) {
                        results.push({ action: 'add', column: col.name, success: false, error: err.message });
                    }
                }
            }
        }
        
        if (action === 'removeExtra' || action === 'fullSync') {
            const conn = dbConnections.getActiveConnection(connectionId);
            if (conn.type === 'sqlite') {
                for (const col of targetSchema) {
                    if (!sourceMap.has(col.name) && !col.primaryKey) {
                        results.push({ 
                            action: 'remove', 
                            column: col.name, 
                            success: false, 
                            error: 'SQLite不支持DROP COLUMN，请手动处理' 
                        });
                    }
                }
            } else if (conn.type === 'mysql') {
                for (const col of targetSchema) {
                    if (!sourceMap.has(col.name) && !col.primaryKey) {
                        try {
                            const sql = `ALTER TABLE \`${targetTable}\` DROP COLUMN \`${col.name}\``;
                            await dbConnections.executeQuery(connectionId, sql);
                            results.push({ action: 'remove', column: col.name, success: true });
                        } catch (err) {
                            results.push({ action: 'remove', column: col.name, success: false, error: err.message });
                        }
                    }
                }
            }
        }
        
        res.json({ success: true, results });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/copy-structure', async (req, res) => {
    try {
        const { connectionId, sourceTable, targetTable, copyData = false } = req.body;
        await dbConnections.connect(connectionId);
        
        const conn = dbConnections.getActiveConnection(connectionId);
        const sourceSchema = await dbConnections.getTableSchema(connectionId, sourceTable);
        
        if (conn.type === 'sqlite') {
            const schemaResult = conn.db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name=?`).get(sourceTable);
            if (!schemaResult) throw new Error('源表不存在');
            
            const newSql = schemaResult.sql.replace(new RegExp(`\`${sourceTable}\``, 'g'), `\`${targetTable}\``);
            await dbConnections.executeQuery(connectionId, newSql);
        } else if (conn.type === 'mysql') {
            await dbConnections.executeQuery(connectionId, `CREATE TABLE \`${targetTable}\` LIKE \`${sourceTable}\``);
        }
        
        if (copyData) {
            const data = await dbConnections.executeQuery(connectionId, `SELECT * FROM \`${sourceTable}\``);
            for (const row of data.rows) {
                const columns = Object.keys(row).map(c => `\`${c}\``).join(', ');
                const values = Object.values(row);
                const placeholders = values.map(() => '?').join(', ');
                const sql = `INSERT INTO \`${targetTable}\` (${columns}) VALUES (${placeholders})`;
                await dbConnections.executeQuery(connectionId, sql, values);
            }
        }
        
        res.json({ success: true, message: '表结构复制成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
