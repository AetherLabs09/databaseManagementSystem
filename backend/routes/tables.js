const express = require('express');
const router = express.Router();
const dbConnections = require('../utils/dbConnections');

router.get('/list/:connectionId', async (req, res) => {
    try {
        await dbConnections.connect(req.params.connectionId);
        const tables = await dbConnections.getTables(req.params.connectionId);
        res.json(tables);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/schema/:connectionId/:tableName', async (req, res) => {
    try {
        await dbConnections.connect(req.params.connectionId);
        const schema = await dbConnections.getTableSchema(req.params.connectionId, req.params.tableName);
        res.json(schema);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/create', async (req, res) => {
    try {
        const { connectionId, tableName, columns } = req.body;
        await dbConnections.connect(connectionId);
        
        const conn = dbConnections.getActiveConnection(connectionId);
        if (!conn) throw new Error('连接未激活');

        const columnDefs = columns.map(col => {
            let def = `\`${col.name}\` ${col.type}`;
            if (col.primaryKey) def += ' PRIMARY KEY';
            if (col.autoIncrement && conn.type === 'sqlite') def += ' AUTOINCREMENT';
            if (col.autoIncrement && conn.type === 'mysql') def += ' AUTO_INCREMENT';
            if (col.notNull) def += ' NOT NULL';
            if (col.defaultValue !== null && col.defaultValue !== undefined) {
                def += ` DEFAULT '${col.defaultValue}'`;
            }
            return def;
        }).join(', ');

        const sql = `CREATE TABLE \`${tableName}\` (${columnDefs})`;
        await dbConnections.executeQuery(connectionId, sql);
        res.json({ success: true, message: '表创建成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/drop/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        await dbConnections.connect(connectionId);
        
        const sql = `DROP TABLE IF EXISTS \`${tableName}\``;
        await dbConnections.executeQuery(connectionId, sql);
        res.json({ success: true, message: '表删除成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/add-column', async (req, res) => {
    try {
        const { connectionId, tableName, column } = req.body;
        await dbConnections.connect(connectionId);
        
        let def = `\`${column.name}\` ${column.type}`;
        if (column.notNull) def += ' NOT NULL';
        if (column.defaultValue !== null && column.defaultValue !== undefined) {
            def += ` DEFAULT '${column.defaultValue}'`;
        }

        const sql = `ALTER TABLE \`${tableName}\` ADD COLUMN ${def}`;
        await dbConnections.executeQuery(connectionId, sql);
        res.json({ success: true, message: '字段添加成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/rename', async (req, res) => {
    try {
        const { connectionId, oldName, newName } = req.body;
        await dbConnections.connect(connectionId);
        
        const conn = dbConnections.getActiveConnection(connectionId);
        if (conn.type === 'sqlite') {
            const sql = `ALTER TABLE \`${oldName}\` RENAME TO \`${newName}\``;
            await dbConnections.executeQuery(connectionId, sql);
        } else if (conn.type === 'mysql') {
            const sql = `RENAME TABLE \`${oldName}\` TO \`${newName}\``;
            await dbConnections.executeQuery(connectionId, sql);
        }
        res.json({ success: true, message: '表重命名成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/copy', async (req, res) => {
    try {
        const { connectionId, sourceTable, targetTable } = req.body;
        await dbConnections.connect(connectionId);
        
        const conn = dbConnections.getActiveConnection(connectionId);
        if (conn.type === 'sqlite') {
            const schema = conn.db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name=?`).get(sourceTable);
            if (!schema) throw new Error('源表不存在');
            const newSql = schema.sql.replace(new RegExp(`\`${sourceTable}\``, 'g'), `\`${targetTable}\``);
            await dbConnections.executeQuery(connectionId, newSql);
        } else if (conn.type === 'mysql') {
            await dbConnections.executeQuery(connectionId, `CREATE TABLE \`${targetTable}\` LIKE \`${sourceTable}\``);
        }
        res.json({ success: true, message: '表结构复制成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
