const express = require('express');
const router = express.Router();
const dbConnections = require('../utils/dbConnections');

router.get('/query/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        const { page = 1, pageSize = 20, ...filters } = req.query;
        
        await dbConnections.connect(connectionId);
        const conn = dbConnections.getActiveConnection(connectionId);
        
        let whereClause = '';
        const params = [];
        
        if (Object.keys(filters).length > 0) {
            const conditions = [];
            for (const [key, value] of Object.entries(filters)) {
                if (value) {
                    conditions.push(`\`${key}\` LIKE ?`);
                    params.push(`%${value}%`);
                }
            }
            if (conditions.length > 0) {
                whereClause = ' WHERE ' + conditions.join(' AND ');
            }
        }

        const countSql = `SELECT COUNT(*) as total FROM \`${tableName}\`${whereClause}`;
        const countResult = await dbConnections.executeQuery(connectionId, countSql, params);
        const total = countResult.rows[0].total;

        const offset = (parseInt(page) - 1) * parseInt(pageSize);
        let dataSql;
        if (conn.type === 'sqlite') {
            dataSql = `SELECT * FROM \`${tableName}\`${whereClause} LIMIT ? OFFSET ?`;
        } else {
            dataSql = `SELECT * FROM \`${tableName}\`${whereClause} LIMIT ? OFFSET ?`;
        }
        
        const dataResult = await dbConnections.executeQuery(connectionId, dataSql, [...params, parseInt(pageSize), offset]);
        
        res.json({
            data: dataResult.rows,
            total,
            page: parseInt(page),
            pageSize: parseInt(pageSize)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/insert/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        const data = req.body;
        
        await dbConnections.connect(connectionId);
        
        const columns = Object.keys(data);
        const values = Object.values(data);
        const placeholders = values.map(() => '?').join(', ');
        const columnNames = columns.map(c => `\`${c}\``).join(', ');
        
        const sql = `INSERT INTO \`${tableName}\` (${columnNames}) VALUES (${placeholders})`;
        const result = await dbConnections.executeQuery(connectionId, sql, values);
        
        res.json({ success: true, message: '数据插入成功', insertId: result.lastInsertRowid });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/update/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        const { data, where } = req.body;
        
        await dbConnections.connect(connectionId);
        
        const setClause = Object.keys(data).map(k => `\`${k}\` = ?`).join(', ');
        const values = [...Object.values(data), ...Object.values(where)];
        const whereClause = Object.keys(where).map(k => `\`${k}\` = ?`).join(' AND ');
        
        const sql = `UPDATE \`${tableName}\` SET ${setClause} WHERE ${whereClause}`;
        const result = await dbConnections.executeQuery(connectionId, sql, values);
        
        res.json({ success: true, message: '数据更新成功', changes: result.changes });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/delete/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        const { where } = req.body;
        
        await dbConnections.connect(connectionId);
        
        const whereClause = Object.keys(where).map(k => `\`${k}\` = ?`).join(' AND ');
        const values = Object.values(where);
        
        const sql = `DELETE FROM \`${tableName}\` WHERE ${whereClause}`;
        const result = await dbConnections.executeQuery(connectionId, sql, values);
        
        res.json({ success: true, message: '数据删除成功', changes: result.changes });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/batch-delete/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        const { rows } = req.body;
        
        await dbConnections.connect(connectionId);
        
        let totalChanges = 0;
        for (const row of rows) {
            const whereClause = Object.keys(row).map(k => `\`${k}\` = ?`).join(' AND ');
            const values = Object.values(row);
            const sql = `DELETE FROM \`${tableName}\` WHERE ${whereClause}`;
            const result = await dbConnections.executeQuery(connectionId, sql, values);
            totalChanges += result.changes;
        }
        
        res.json({ success: true, message: '批量删除成功', changes: totalChanges });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/batch-insert/:connectionId/:tableName', async (req, res) => {
    try {
        const { connectionId, tableName } = req.params;
        const { rows } = req.body;
        
        await dbConnections.connect(connectionId);
        
        let insertCount = 0;
        for (const data of rows) {
            const columns = Object.keys(data);
            const values = Object.values(data);
            const placeholders = values.map(() => '?').join(', ');
            const columnNames = columns.map(c => `\`${c}\``).join(', ');
            const sql = `INSERT INTO \`${tableName}\` (${columnNames}) VALUES (${placeholders})`;
            await dbConnections.executeQuery(connectionId, sql, values);
            insertCount++;
        }
        
        res.json({ success: true, message: '批量插入成功', count: insertCount });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
