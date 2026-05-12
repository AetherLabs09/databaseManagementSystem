const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const dbConnections = require('./utils/dbConnections');
const connectionsRouter = require('./routes/connections');
const databaseRouter = require('./routes/database');
const tablesRouter = require('./routes/tables');
const dataRouter = require('./routes/data');
const sqlRouter = require('./routes/sql');
const importExportRouter = require('./routes/importExport');
const backupRouter = require('./routes/backup');
const usersRouter = require('./routes/users');
const compareRouter = require('./routes/compare');

app.use('/api/connections', connectionsRouter);
app.use('/api/database', databaseRouter);
app.use('/api/tables', tablesRouter);
app.use('/api/data', dataRouter);
app.use('/api/sql', sqlRouter);
app.use('/api/import-export', importExportRouter);
app.use('/api/backup', backupRouter);
app.use('/api/users', usersRouter);
app.use('/api/compare', compareRouter);

const dbDir = path.join(__dirname, '..', 'db');
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

const connectionsFile = path.join(dbDir, 'connections.json');
if (!fs.existsSync(connectionsFile)) {
    fs.writeFileSync(connectionsFile, JSON.stringify([], null, 2));
}

const usersFile = path.join(dbDir, 'users.json');
if (!fs.existsSync(usersFile)) {
    const bcrypt = require('bcryptjs');
    const defaultPassword = bcrypt.hashSync('admin123', 10);
    fs.writeFileSync(usersFile, JSON.stringify([{
        id: '1',
        username: 'admin',
        password: defaultPassword,
        role: 'admin',
        permissions: { all: true },
        createdAt: new Date().toISOString()
    }], null, 2));
}

const logsFile = path.join(dbDir, 'operation_logs.json');
if (!fs.existsSync(logsFile)) {
    fs.writeFileSync(logsFile, JSON.stringify([], null, 2));
}

const sqlTemplatesFile = path.join(dbDir, 'sql_templates.json');
if (!fs.existsSync(sqlTemplatesFile)) {
    fs.writeFileSync(sqlTemplatesFile, JSON.stringify([], null, 2));
}

const backupDir = path.join(dbDir, 'backups');
if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
}

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(500).json({ error: err.message || '服务器内部错误' });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`数据库管理系统后端服务运行在端口 ${PORT}`);
});
