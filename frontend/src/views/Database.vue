<template>
  <div class="database-page">
    <el-row :gutter="20">
      <el-col :span="8">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>数据库列表</span>
              <el-button type="primary" size="small" @click="showCreateDbDialog">
                <el-icon><Plus /></el-icon>
                新建数据库
              </el-button>
            </div>
          </template>
          <el-table :data="databases" stripe max-height="400">
            <el-table-column prop="name" label="数据库名称" />
            <el-table-column prop="size" label="大小" width="100">
              <template #default="{ row }">{{ formatSize(row.size) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="120">
              <template #default="{ row }">
                <el-button type="danger" size="small" @click="handleDeleteDb(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
      <el-col :span="16">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>数据表管理</span>
              <div>
                <el-select v-model="selectedConnection" placeholder="选择连接" style="width: 200px; margin-right: 10px" @change="handleConnectionChange">
                  <el-option v-for="conn in store.connections" :key="conn.id" :label="conn.name" :value="conn.id" />
                </el-select>
                <el-button type="primary" size="small" @click="showCreateTableDialog" :disabled="!selectedConnection">
                  <el-icon><Plus /></el-icon>
                  新建表
                </el-button>
              </div>
            </div>
          </template>
          <el-table :data="tables" stripe max-height="400">
            <el-table-column prop="name" label="表名" v-if="tables.length && typeof tables[0] === 'object'" />
            <el-table-column label="表名" v-else>
              <template #default="{ row }">{{ row }}</template>
            </el-table-column>
            <el-table-column label="操作" width="300">
              <template #default="{ row }">
                <el-button type="primary" size="small" @click="showTableSchema(row)">查看结构</el-button>
                <el-button type="default" size="small" @click="showCopyTableDialog(row)">复制</el-button>
                <el-button type="danger" size="small" @click="handleDropTable(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <el-dialog v-model="createDbDialog" title="新建数据库" width="400px">
      <el-form :model="dbForm" ref="dbFormRef" label-width="100px">
        <el-form-item label="数据库名称" prop="name" :rules="[{ required: true, message: '请输入数据库名称' }]">
          <el-input v-model="dbForm.name" placeholder="请输入数据库名称" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createDbDialog = false">取消</el-button>
        <el-button type="primary" @click="handleCreateDb">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="createTableDialog" title="新建数据表" width="600px">
      <el-form :model="tableForm" ref="tableFormRef" label-width="100px">
        <el-form-item label="表名" prop="tableName" :rules="[{ required: true, message: '请输入表名' }]">
          <el-input v-model="tableForm.tableName" placeholder="请输入表名" />
        </el-form-item>
        <el-form-item label="字段定义">
          <el-table :data="tableForm.columns" border size="small">
            <el-table-column prop="name" label="字段名" width="120">
              <template #default="{ row }">
                <el-input v-model="row.name" size="small" />
              </template>
            </el-table-column>
            <el-table-column prop="type" label="类型" width="120">
              <template #default="{ row }">
                <el-select v-model="row.type" size="small">
                  <el-option label="INTEGER" value="INTEGER" />
                  <el-option label="TEXT" value="TEXT" />
                  <el-option label="REAL" value="REAL" />
                  <el-option label="BLOB" value="BLOB" />
                  <el-option label="VARCHAR(255)" value="VARCHAR(255)" />
                  <el-option label="DATETIME" value="DATETIME" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column prop="primaryKey" label="主键" width="60">
              <template #default="{ row }">
                <el-checkbox v-model="row.primaryKey" />
              </template>
            </el-table-column>
            <el-table-column prop="autoIncrement" label="自增" width="60">
              <template #default="{ row }">
                <el-checkbox v-model="row.autoIncrement" />
              </template>
            </el-table-column>
            <el-table-column prop="notNull" label="非空" width="60">
              <template #default="{ row }">
                <el-checkbox v-model="row.notNull" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="80">
              <template #default="{ $index }">
                <el-button type="danger" size="small" @click="removeColumn($index)" :icon="Delete" circle />
              </template>
            </el-table-column>
          </el-table>
          <el-button type="primary" size="small" @click="addColumn" style="margin-top: 10px">添加字段</el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createTableDialog = false">取消</el-button>
        <el-button type="primary" @click="handleCreateTable" :loading="loading">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="schemaDialog" title="表结构" width="700px">
      <el-table :data="tableSchema" stripe>
        <el-table-column prop="name" label="字段名" />
        <el-table-column prop="type" label="类型" />
        <el-table-column prop="primaryKey" label="主键" width="80">
          <template #default="{ row }">
            <el-tag v-if="row.primaryKey" type="success">是</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="notNull" label="非空" width="80">
          <template #default="{ row }">
            <el-tag v-if="row.notNull" type="warning">是</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="defaultValue" label="默认值" />
      </el-table>
    </el-dialog>

    <el-dialog v-model="copyTableDialog" title="复制表结构" width="400px">
      <el-form :model="copyForm" ref="copyFormRef" label-width="100px">
        <el-form-item label="新表名" prop="targetTable" :rules="[{ required: true, message: '请输入新表名' }]">
          <el-input v-model="copyForm.targetTable" placeholder="请输入新表名" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="copyTableDialog = false">取消</el-button>
        <el-button type="primary" @click="handleCopyTable" :loading="loading">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete } from '@element-plus/icons-vue'
import api from '../utils/api'
import { useAppStore } from '../stores/app'

const store = useAppStore()
const databases = ref([])
const tables = ref([])
const selectedConnection = ref(null)
const loading = ref(false)

const createDbDialog = ref(false)
const createTableDialog = ref(false)
const schemaDialog = ref(false)
const copyTableDialog = ref(false)

const dbForm = reactive({ name: '' })
const tableForm = reactive({
  tableName: '',
  columns: [{ name: 'id', type: 'INTEGER', primaryKey: true, autoIncrement: true, notNull: true }]
})
const tableSchema = ref([])
const copyForm = reactive({ sourceTable: '', targetTable: '' })

onMounted(() => {
  loadDatabases()
  if (store.currentConnection) {
    selectedConnection.value = store.currentConnection.id
    loadTables()
  }
})

async function loadDatabases() {
  try {
    const data = await api.get('/database/files')
    databases.value = data
  } catch (e) {
    console.error(e)
  }
}

async function loadTables() {
  if (!selectedConnection.value) return
  try {
    const data = await api.get(`/tables/list/${selectedConnection.value}`)
    tables.value = data
  } catch (e) {
    tables.value = []
  }
}

function handleConnectionChange() {
  loadTables()
}

function formatSize(bytes) {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

function showCreateDbDialog() {
  dbForm.name = ''
  createDbDialog.value = true
}

async function handleCreateDb() {
  if (!dbForm.name) {
    ElMessage.warning('请输入数据库名称')
    return
  }
  try {
    await api.post('/database/create', { name: dbForm.name })
    ElMessage.success('数据库创建成功')
    createDbDialog.value = false
    loadDatabases()
  } catch (e) {
    console.error(e)
  }
}

async function handleDeleteDb(row) {
  try {
    await ElMessageBox.confirm('确定要删除此数据库吗？此操作不可恢复！', '警告', { type: 'warning' })
    await api.delete(`/database/delete/${row.name}`)
    ElMessage.success('数据库删除成功')
    loadDatabases()
  } catch (e) {
    if (e !== 'cancel') console.error(e)
  }
}

function showCreateTableDialog() {
  tableForm.tableName = ''
  tableForm.columns = [{ name: 'id', type: 'INTEGER', primaryKey: true, autoIncrement: true, notNull: true }]
  createTableDialog.value = true
}

function addColumn() {
  tableForm.columns.push({ name: '', type: 'TEXT', primaryKey: false, autoIncrement: false, notNull: false })
}

function removeColumn(index) {
  if (tableForm.columns.length > 1) {
    tableForm.columns.splice(index, 1)
  }
}

async function handleCreateTable() {
  if (!tableForm.tableName) {
    ElMessage.warning('请输入表名')
    return
  }
  try {
    loading.value = true
    await api.post('/tables/create', {
      connectionId: selectedConnection.value,
      tableName: tableForm.tableName,
      columns: tableForm.columns
    })
    ElMessage.success('表创建成功')
    createTableDialog.value = false
    loadTables()
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

async function showTableSchema(row) {
  const tableName = typeof row === 'string' ? row : row.name
  try {
    const data = await api.get(`/tables/schema/${selectedConnection.value}/${tableName}`)
    tableSchema.value = data
    schemaDialog.value = true
  } catch (e) {
    console.error(e)
  }
}

function showCopyTableDialog(row) {
  const tableName = typeof row === 'string' ? row : row.name
  copyForm.sourceTable = tableName
  copyForm.targetTable = tableName + '_copy'
  copyTableDialog.value = true
}

async function handleCopyTable() {
  try {
    loading.value = true
    await api.post('/tables/copy', {
      connectionId: selectedConnection.value,
      sourceTable: copyForm.sourceTable,
      targetTable: copyForm.targetTable
    })
    ElMessage.success('表结构复制成功')
    copyTableDialog.value = false
    loadTables()
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

async function handleDropTable(row) {
  const tableName = typeof row === 'string' ? row : row.name
  try {
    await ElMessageBox.confirm(`确定要删除表 ${tableName} 吗？此操作不可恢复！`, '警告', { type: 'warning' })
    await api.delete(`/tables/drop/${selectedConnection.value}/${tableName}`)
    ElMessage.success('表删除成功')
    loadTables()
  } catch (e) {
    if (e !== 'cancel') console.error(e)
  }
}
</script>

<style scoped>
.database-page {
  height: 100%;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
