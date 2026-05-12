<template>
  <div class="connections-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>数据库连接管理</span>
          <el-button type="primary" @click="showAddDialog">
            <el-icon><Plus /></el-icon>
            新建连接
          </el-button>
        </div>
      </template>
      <el-table :data="store.connections" stripe>
        <el-table-column prop="name" label="连接名称" />
        <el-table-column prop="type" label="类型" width="100">
          <template #default="{ row }">
            <el-tag :type="row.type === 'sqlite' ? 'success' : 'primary'">{{ row.type?.toUpperCase() }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="host" label="主机">
          <template #default="{ row }">{{ row.type === 'sqlite' ? row.filePath || '本地文件' : row.host }}</template>
        </el-table-column>
        <el-table-column prop="database" label="数据库" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.id === store.currentConnection?.id ? 'success' : 'info'">
              {{ row.id === store.currentConnection?.id ? '已连接' : '未连接' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="handleConnect(row)" v-if="row.id !== store.currentConnection?.id">连接</el-button>
            <el-button type="warning" size="small" @click="handleDisconnect(row)" v-else>断开</el-button>
            <el-button type="default" size="small" @click="showEditDialog(row)">编辑</el-button>
            <el-button type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑连接' : '新建连接'" width="500px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="连接名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入连接名称" />
        </el-form-item>
        <el-form-item label="数据库类型" prop="type">
          <el-select v-model="form.type" @change="handleTypeChange">
            <el-option label="SQLite" value="sqlite" />
            <el-option label="MySQL" value="mysql" />
          </el-select>
        </el-form-item>
        <template v-if="form.type === 'sqlite'">
          <el-form-item label="文件路径" prop="filePath">
            <el-input v-model="form.filePath" placeholder="留空则自动创建" />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item label="主机地址" prop="host">
            <el-input v-model="form.host" placeholder="请输入主机地址" />
          </el-form-item>
          <el-form-item label="端口" prop="port">
            <el-input-number v-model="form.port" :min="1" :max="65535" />
          </el-form-item>
          <el-form-item label="用户名" prop="username">
            <el-input v-model="form.username" placeholder="请输入用户名" />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input v-model="form.password" type="password" placeholder="请输入密码" show-password />
          </el-form-item>
          <el-form-item label="数据库" prop="database">
            <el-input v-model="form.database" placeholder="请输入数据库名" />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="loading">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api from '../utils/api'
import { useAppStore } from '../stores/app'

const store = useAppStore()
const formRef = ref()
const dialogVisible = ref(false)
const isEdit = ref(false)
const loading = ref(false)
const editId = ref(null)

const form = reactive({
  name: '',
  type: 'sqlite',
  host: '',
  port: 3306,
  username: '',
  password: '',
  database: '',
  filePath: ''
})

const rules = {
  name: [{ required: true, message: '请输入连接名称', trigger: 'blur' }],
  type: [{ required: true, message: '请选择数据库类型', trigger: 'change' }]
}

onMounted(() => {
  store.loadConnections()
})

function handleTypeChange() {
  if (form.type === 'sqlite') {
    form.host = ''
    form.port = 3306
    form.username = ''
    form.password = ''
    form.database = ''
  } else {
    form.filePath = ''
  }
}

function showAddDialog() {
  isEdit.value = false
  editId.value = null
  Object.assign(form, {
    name: '',
    type: 'sqlite',
    host: '',
    port: 3306,
    username: '',
    password: '',
    database: '',
    filePath: ''
  })
  dialogVisible.value = true
}

function showEditDialog(row) {
  isEdit.value = true
  editId.value = row.id
  Object.assign(form, {
    name: row.name,
    type: row.type || 'sqlite',
    host: row.host || '',
    port: row.port || 3306,
    username: row.username || '',
    password: '',
    database: row.database || '',
    filePath: row.filePath || ''
  })
  dialogVisible.value = true
}

async function handleSubmit() {
  try {
    await formRef.value.validate()
    loading.value = true
    if (isEdit.value) {
      await api.put(`/connections/${editId.value}`, form)
      ElMessage.success('更新成功')
    } else {
      await api.post('/connections', form)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    store.loadConnections()
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

async function handleConnect(row) {
  try {
    await store.connectDatabase(row.id)
    ElMessage.success('连接成功')
  } catch (e) {
    ElMessage.error('连接失败')
  }
}

async function handleDisconnect(row) {
  try {
    await api.post(`/connections/${row.id}/disconnect`)
    store.currentConnection = null
    store.tables = []
    ElMessage.success('已断开连接')
  } catch (e) {
    console.error(e)
  }
}

async function handleDelete(row) {
  try {
    await ElMessageBox.confirm('确定要删除此连接吗？', '提示', { type: 'warning' })
    await api.delete(`/connections/${row.id}`)
    if (store.currentConnection?.id === row.id) {
      store.currentConnection = null
      store.tables = []
    }
    store.loadConnections()
    ElMessage.success('删除成功')
  } catch (e) {
    if (e !== 'cancel') console.error(e)
  }
}
</script>

<style scoped>
.connections-page {
  height: 100%;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
