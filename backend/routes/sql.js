const express = require('express');
const router = express.Router();
const dbConnections = require('../utils/dbConnections');
const path = require('path');
const fs = require('fs');

const dbDir = path.join(__dirname, '..', '..', 'db');
const templatesFile = path.join(dbDir, 'sql_templates.json');

router.post('/execute/:connectionId', async (req, res) => {
    try {
        const { connectionId } = req.params;
        const { sql } = req.body;
        
        await dbConnections.connect(connectionId);
        
        const sqlStatements = sql.split(';').filter(s => s.trim());
        const results = [];
        
        for (const statement of sqlStatements) {
            const trimmedSql = statement.trim();
            if (!trimmedSql) continue;
            
            try {
                const result = await dbConnections.executeQuery(connectionId, trimmedSql);
                results.push({
                    sql: trimmedSql,
                    success: true,
                    rows: result.rows,
                    changes: result.changes || 0,
                    insertId: result.lastInsertRowid
                });
            } catch (err) {
                results.push({
                    sql: trimmedSql,
                    success: false,
                    error: err.message
                });
            }
        }
        
        res.json({ results });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/templates', (req, res) => {
    try {
        if (fs.existsSync(templatesFile)) {
            const templates = JSON.parse(fs.readFileSync(templatesFile, 'utf-8'));
            res.json(templates);
        } else {
            res.json([]);
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/templates', (req, res) => {
    try {
        const { name, sql, description } = req.body;
        let templates = [];
        if (fs.existsSync(templatesFile)) {
            templates = JSON.parse(fs.readFileSync(templatesFile, 'utf-8'));
        }
        const template = {
            id: Date.now().toString(),
            name,
            sql,
            description,
            createdAt: new Date().toISOString()
        };
        templates.push(template);
        fs.writeFileSync(templatesFile, JSON.stringify(templates, null, 2));
        res.json(template);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/templates/:id', (req, res) => {
    try {
        const { id } = req.params;
        const { name, sql, description } = req.body;
        let templates = [];
        if (fs.existsSync(templatesFile)) {
            templates = JSON.parse(fs.readFileSync(templatesFile, 'utf-8'));
        }
        const index = templates.findIndex(t => t.id === id);
        if (index === -1) {
            return res.status(404).json({ error: '模板不存在' });
        }
        templates[index] = {
            ...templates[index],
            name,
            sql,
            description,
            updatedAt: new Date().toISOString()
        };
        fs.writeFileSync(templatesFile, JSON.stringify(templates, null, 2));
        res.json(templates[index]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/templates/:id', (req, res) => {
    try {
        const { id } = req.params;
        let templates = [];
        if (fs.existsSync(templatesFile)) {
            templates = JSON.parse(fs.readFileSync(templatesFile, 'utf-8'));
        }
        templates = templates.filter(t => t.id !== id);
        fs.writeFileSync(templatesFile, JSON.stringify(templates, null, 2));
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
