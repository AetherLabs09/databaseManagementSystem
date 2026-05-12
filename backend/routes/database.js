const express = require('express');
const router = express.Router();
const dbConnections = require('../utils/dbConnections');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dbDir = path.join(__dirname, '..', '..', 'db');

router.get('/list/:connectionId', async (req, res) => {
    try {
        await dbConnections.connect(req.params.connectionId);
        const databases = await dbConnections.getDatabases(req.params.connectionId);
        res.json(databases);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/create', (req, res) => {
    try {
        const { name } = req.body;
        if (!name) {
            return res.status(400).json({ error: '数据库名称不能为空' });
        }
        const dbPath = path.join(dbDir, name + '.db');
        if (fs.existsSync(dbPath)) {
            return res.status(400).json({ error: '数据库已存在' });
        }
        const db = new Database(dbPath);
        db.close();
        res.json({ success: true, message: '数据库创建成功', path: dbPath });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/delete/:name', (req, res) => {
    try {
        const { name } = req.params;
        const dbPath = path.join(dbDir, name + '.db');
        if (!fs.existsSync(dbPath)) {
            return res.status(404).json({ error: '数据库不存在' });
        }
        fs.unlinkSync(dbPath);
        res.json({ success: true, message: '数据库删除成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/files', (req, res) => {
    try {
        const files = fs.readdirSync(dbDir).filter(f => f.endsWith('.db'));
        res.json(files.map(f => ({
            name: f.replace('.db', ''),
            path: path.join(dbDir, f),
            size: fs.statSync(path.join(dbDir, f)).size,
            modified: fs.statSync(path.join(dbDir, f)).mtime
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
