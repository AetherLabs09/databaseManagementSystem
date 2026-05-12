const express = require('express');
const router = express.Router();
const dbConnections = require('../utils/dbConnections');

router.get('/', (req, res) => {
    try {
        const connections = dbConnections.getSavedConnections();
        res.json(connections);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/', (req, res) => {
    try {
        const connection = dbConnections.addConnection(req.body);
        res.json(connection);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/:id', (req, res) => {
    try {
        const connection = dbConnections.updateConnection(req.params.id, req.body);
        if (!connection) {
            return res.status(404).json({ error: '连接不存在' });
        }
        res.json(connection);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/:id', (req, res) => {
    try {
        const result = dbConnections.deleteConnection(req.params.id);
        if (!result) {
            return res.status(404).json({ error: '连接不存在' });
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/:id/connect', async (req, res) => {
    try {
        const result = await dbConnections.connect(req.params.id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/:id/disconnect', (req, res) => {
    try {
        dbConnections.closeConnection(req.params.id);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/:id/status', (req, res) => {
    try {
        const active = dbConnections.getActiveConnection(req.params.id);
        res.json({ connected: !!active });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
