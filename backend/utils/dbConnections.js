const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const mysql = require('mysql2/promise');

const dbDir = path.join(__dirname, '..', '..', 'db');
const connectionsFile = path.join(dbDir, 'connections.json');

class DBConnections {
    constructor() {
        this.connections = new Map();
        this.loadConnections();
    }

    loadConnections() {
        if (fs.existsSync(connectionsFile)) {
            const data = JSON.parse(fs.readFileSync(connectionsFile, 'utf-8'));
            this.savedConnections = data;
        } else {
            this.savedConnections = [];
        }
    }

    saveConnections() {
        fs.writeFileSync(connectionsFile, JSON.stringify(this.savedConnections, null, 2));
    }

    getSavedConnections() {
        return this.savedConnections.map(conn => {
            const { password, ...rest } = conn;
            return rest;
        });
    }

    addConnection(config) {
        const id = Date.now().toString();
        const connection = { id, ...config, createdAt: new Date().toISOString() };
        this.savedConnections.push(connection);
        this.saveConnections();
        return connection;
    }

    updateConnection(id, config) {
        const index = this.savedConnections.findIndex(c => c.id === id);
        if (index === -1) return null;
        this.savedConnections[index] = { ...this.savedConnections[index], ...config, updatedAt: new Date().toISOString() };
        this.saveConnections();
        return this.savedConnections[index];
    }

    deleteConnection(id) {
        const index = this.savedConnections.findIndex(c => c.id === id);
        if (index === -1) return false;
        this.closeConnection(id);
        this.savedConnections.splice(index, 1);
        this.saveConnections();
        return true;
    }

    getConnectionConfig(id) {
        return this.savedConnections.find(c => c.id === id);
    }

    async connect(id) {
        const config = this.getConnectionConfig(id);
        if (!config) throw new Error('连接配置不存在');

        if (this.connections.has(id)) {
            return { success: true, message: '连接已存在' };
        }

        try {
            if (config.type === 'sqlite') {
                const dbPath = config.filePath || path.join(dbDir, config.name + '.db');
                const db = new Database(dbPath);
                this.connections.set(id, { type: 'sqlite', db, config });
                return { success: true, message: 'SQLite连接成功' };
            } else if (config.type === 'mysql') {
                const connection = await mysql.createConnection({
                    host: config.host,
                    port: config.port || 3306,
                    user: config.username,
                    password: config.password,
                    database: config.database
                });
                this.connections.set(id, { type: 'mysql', db: connection, config });
                return { success: true, message: 'MySQL连接成功' };
            }
            throw new Error('不支持的数据库类型');
        } catch (err) {
            throw new Error(`连接失败: ${err.message}`);
        }
    }

    closeConnection(id) {
        const conn = this.connections.get(id);
        if (conn) {
            if (conn.type === 'sqlite') {
                conn.db.close();
            } else if (conn.type === 'mysql') {
                conn.db.end();
            }
            this.connections.delete(id);
        }
    }

    getActiveConnection(id) {
        return this.connections.get(id);
    }

    async executeQuery(id, sql, params = []) {
        const conn = this.connections.get(id);
        if (!conn) throw new Error('连接未激活');

        if (conn.type === 'sqlite') {
            try {
                if (sql.trim().toUpperCase().startsWith('SELECT') || 
                    sql.trim().toUpperCase().startsWith('PRAGMA')) {
                    const stmt = conn.db.prepare(sql);
                    const rows = stmt.all(...params);
                    return { rows, changes: 0 };
                } else {
                    const stmt = conn.db.prepare(sql);
                    const result = stmt.run(...params);
                    return { rows: [], changes: result.changes, lastInsertRowid: result.lastInsertRowid };
                }
            } catch (err) {
                throw new Error(`SQL执行错误: ${err.message}`);
            }
        } else if (conn.type === 'mysql') {
            try {
                const [rows, fields] = await conn.db.execute(sql, params);
                if (Array.isArray(rows)) {
                    return { rows, changes: rows.affectedRows || 0 };
                }
                return { rows: [], changes: rows.affectedRows || 0, lastInsertRowid: rows.insertId };
            } catch (err) {
                throw new Error(`SQL执行错误: ${err.message}`);
            }
        }
    }

    async getTables(id) {
        const conn = this.connections.get(id);
        if (!conn) throw new Error('连接未激活');

        if (conn.type === 'sqlite') {
            const result = conn.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
            return result.map(r => r.name);
        } else if (conn.type === 'mysql') {
            const [rows] = await conn.db.execute('SHOW TABLES');
            return rows.map(r => Object.values(r)[0]);
        }
        return [];
    }

    async getTableSchema(id, tableName) {
        const conn = this.connections.get(id);
        if (!conn) throw new Error('连接未激活');

        if (conn.type === 'sqlite') {
            const pragmaInfo = conn.db.prepare(`PRAGMA table_info(${tableName})`).all();
            return pragmaInfo.map(col => ({
                name: col.name,
                type: col.type,
                notNull: col.notnull === 1,
                defaultValue: col.dflt_value,
                primaryKey: col.pk === 1,
                autoIncrement: col.pk === 1
            }));
        } else if (conn.type === 'mysql') {
            const [rows] = await conn.db.execute(`DESCRIBE ${tableName}`);
            return rows.map(col => ({
                name: col.Field,
                type: col.Type,
                notNull: col.Null === 'NO',
                defaultValue: col.Default,
                primaryKey: col.Key === 'PRI',
                autoIncrement: col.Extra === 'auto_increment'
            }));
        }
        return [];
    }

    async getDatabases(id) {
        const conn = this.connections.get(id);
        if (!conn) throw new Error('连接未激活');

        if (conn.type === 'sqlite') {
            return [conn.config.name || 'main'];
        } else if (conn.type === 'mysql') {
            const [rows] = await conn.db.execute('SHOW DATABASES');
            return rows.map(r => r.Database);
        }
        return [];
    }
}

module.exports = new DBConnections();
