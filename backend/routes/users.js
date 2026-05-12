const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const dbDir = path.join(__dirname, '..', '..', 'db');
const usersFile = path.join(dbDir, 'users.json');
const logsFile = path.join(dbDir, 'operation_logs.json');

const JWT_SECRET = 'db-management-secret-key-2024';

function getUsers() {
    if (fs.existsSync(usersFile)) {
        return JSON.parse(fs.readFileSync(usersFile, 'utf-8'));
    }
    return [];
}

function saveUsers(users) {
    fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
}

function getLogs() {
    if (fs.existsSync(logsFile)) {
        return JSON.parse(fs.readFileSync(logsFile, 'utf-8'));
    }
    return [];
}

function saveLogs(logs) {
    fs.writeFileSync(logsFile, JSON.stringify(logs, null, 2));
}

function addLog(userId, username, action, details) {
    const logs = getLogs();
    logs.push({
        id: Date.now().toString(),
        userId,
        username,
        action,
        details,
        timestamp: new Date().toISOString()
    });
    if (logs.length > 1000) {
        logs.splice(0, logs.length - 1000);
    }
    saveLogs(logs);
}

router.post('/login', (req, res) => {
    try {
        const { username, password } = req.body;
        const users = getUsers();
        const user = users.find(u => u.username === username);
        
        if (!user) {
            return res.status(401).json({ error: '用户名或密码错误' });
        }
        
        const isValid = bcrypt.compareSync(password, user.password);
        if (!isValid) {
            return res.status(401).json({ error: '用户名或密码错误' });
        }
        
        const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
        
        addLog(user.id, user.username, 'login', '用户登录');
        
        res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                permissions: user.permissions
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/verify', (req, res) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        if (!token) {
            return res.status(401).json({ error: '未提供token' });
        }
        
        const decoded = jwt.verify(token, JWT_SECRET);
        const users = getUsers();
        const user = users.find(u => u.id === decoded.id);
        
        if (!user) {
            return res.status(401).json({ error: '用户不存在' });
        }
        
        res.json({
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                permissions: user.permissions
            }
        });
    } catch (err) {
        res.status(401).json({ error: 'token无效' });
    }
});

router.get('/list', (req, res) => {
    try {
        const users = getUsers();
        const safeUsers = users.map(u => ({
            id: u.id,
            username: u.username,
            role: u.role,
            permissions: u.permissions,
            createdAt: u.createdAt
        }));
        res.json(safeUsers);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/create', (req, res) => {
    try {
        const { username, password, role, permissions } = req.body;
        const users = getUsers();
        
        if (users.find(u => u.username === username)) {
            return res.status(400).json({ error: '用户名已存在' });
        }
        
        const hashedPassword = bcrypt.hashSync(password, 10);
        const user = {
            id: Date.now().toString(),
            username,
            password: hashedPassword,
            role: role || 'user',
            permissions: permissions || { all: false, databases: [], tables: [] },
            createdAt: new Date().toISOString()
        };
        
        users.push(user);
        saveUsers(users);
        
        addLog(user.id, user.username, 'create_user', `创建用户: ${username}`);
        
        res.json({ success: true, message: '用户创建成功', id: user.id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/update/:id', (req, res) => {
    try {
        const { id } = req.params;
        const { password, role, permissions } = req.body;
        const users = getUsers();
        
        const index = users.findIndex(u => u.id === id);
        if (index === -1) {
            return res.status(404).json({ error: '用户不存在' });
        }
        
        if (password) {
            users[index].password = bcrypt.hashSync(password, 10);
        }
        if (role) {
            users[index].role = role;
        }
        if (permissions) {
            users[index].permissions = permissions;
        }
        users[index].updatedAt = new Date().toISOString();
        
        saveUsers(users);
        addLog(id, users[index].username, 'update_user', '更新用户信息');
        
        res.json({ success: true, message: '用户更新成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/delete/:id', (req, res) => {
    try {
        const { id } = req.params;
        const users = getUsers();
        
        if (id === '1') {
            return res.status(400).json({ error: '不能删除管理员账号' });
        }
        
        const index = users.findIndex(u => u.id === id);
        if (index === -1) {
            return res.status(404).json({ error: '用户不存在' });
        }
        
        const username = users[index].username;
        users.splice(index, 1);
        saveUsers(users);
        
        addLog(id, username, 'delete_user', `删除用户: ${username}`);
        
        res.json({ success: true, message: '用户删除成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/logs', (req, res) => {
    try {
        const logs = getLogs();
        res.json(logs.reverse());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/permissions/:id', (req, res) => {
    try {
        const { id } = req.params;
        const { permissions } = req.body;
        const users = getUsers();
        
        const index = users.findIndex(u => u.id === id);
        if (index === -1) {
            return res.status(404).json({ error: '用户不存在' });
        }
        
        users[index].permissions = permissions;
        users[index].updatedAt = new Date().toISOString();
        
        saveUsers(users);
        addLog(id, users[index].username, 'update_permissions', '更新权限');
        
        res.json({ success: true, message: '权限更新成功' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
