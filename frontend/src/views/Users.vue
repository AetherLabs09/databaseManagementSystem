<template>
  <div class="users-page">
    <el-row :gutter="20">
      <el-col :span="16">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>用户管理</span>
              <el-button type="primary" @click="showAddUserDialog">
                <el-icon><Plus /></el-icon>
                新建用户
              </el-button>
            </div>
          </template>
          <el-table :data="users" stripe>
            <el-table-column prop="username" label="用户名" />
            <el-table-column prop="role" label="角色" width="100">
              <template #default="{ row }">
                <el-tag :type="row.role === 'admin' ? 'danger' : 'default'">{{ row.role === 'admin' ? '管理员' : '普通用户' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="createdAt" label="创建时间" width="180">
              <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="250">
              <template #default="{ row }">
                <el-button type="primary" size="small" @click="showEditUserDialog(row)" :disabled="row.id === '1'">编辑</el-button>
                <el-button type="warning" size="small" @click="showPermissionDialog(row)" :disabled="row.id === '1'">权限</el-button>
                <el-button type="danger" size="small" @click="handleDeleteUser(row)" :disabled="row.id === '1'">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card>
          <template #header>
            <span>操作日志</span>
          </template>
          <el-timeline>
            <el-timeline-item v-for="log in logs" :key="log.id" :timestamp="formatDate(log.timestamp)" placement="top">
              <el-card>
                <div class="log-content">
                  <div><strong>{{ log.username }}</strong> - {{ log.action }}</div>
                  <div class="log-details">{{ log.details }}</div>
                </div>
              </el-card>
            </el-timeline-item>
          </el-timeline>
        </el-card>
      </el-col>
    </el-row>

    <el-dialog v-model="userDialog" :title="isEdit ? '编辑用户' : '新建用户'" width="400px">
      <el-form :model="userForm" ref="userFormRef" label-width="80px">
        <el-form-item label="用户名" prop="username" :rules="[{ required: true, message: '请输入用户名' }]">
          <el-input v-model="userForm.username" placeholder="请输入用户名" :disabled="isEdit" />
        </el-form-item>
        <el-form-item label="密码" prop="password" :rules="isEdit ? [] : [{ required: true, message: '请输入密码' }]">
          <el-input v-model="userForm.password" type="password" placeholder="请输入密码" show-password />
        </el-form-item>
        <el-form-item label="角色" prop="role">
          <el-select v-model="userForm.role" style="width: 100%">
            <el-option label="管理员" value="admin" />
            <el-option label="普通用户" value="user" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="userDialog = false">取消</el-button>
        <el-button type="primary" @click="handleSaveUser" :loading="saving">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="permissionDialog" title="权限设置" width="500px">
      <el-form label-width="100px">
        <el-form-item label="全部权限">
          <el-switch v-model="permissionForm.all" />
        </el-form-item>
        <template v-if="!permissionForm.all">
          <el-form-item label="可访问数据库">
            <el-select v-model="permissionForm.databases" multiple style="width: 100%">
              <el-option v-for="db in databases" :key="db.name" :label="db.name" :value="db.name" />
            </el-select>
          </el-form-item>
          <el-form-item label="可访问表">
            <el-select v-model="permissionForm.tables" multiple style="width: 100%">
              <el-option v-for="table in allTables" :key="table" :label="table" :value="table" />
            </el-select>
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="permissionDialog = false">取消</el-button>
        <el-button type="primary" @click="handleSavePermission" :loading="saving">确定</el-button>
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
const users = ref([])
const logs = ref([])
const databases = ref([])
const allTables = ref([])
const userDialog = ref(false)
const permissionDialog = ref(false)
const isEdit = ref(false)
const saving = ref(false)
const editUserId = ref(null)

const userForm = reactive({
  username: '',
  password: '',
  role: 'user'
})

const permissionForm = reactive({
  all: false,
  databases: [],
  tables: []
})

onMounted(() => {
  loadUsers()
  loadLogs()
  loadDatabases()
})

async function loadUsers() {
  try {
    const data = await api.get('/users/list')
    users.value = data
  } catch (e) {
    console.error(e)
  }
}

async function loadLogs() {
  try {
    const data = await api.get('/users/logs')
    logs.value = data.slice(0, 20)
  } catch (e) {
    console.error(e)
  }
}

async function loadDatabases() {
  try {
    const data = await api.get('/database/files')
    databases.value = data
    allTables.value = []
    for (const db of data) {
      if (store.currentConnection) {
        const tables = await api.get(`/tables/list/${store.currentConnection.id}`)
        allTables.value = [...allTables.value, ...tables]
      }
    }
  } catch (e) {
    console.error(e)
  }
}

function showAddUserDialog() {
  isEdit.value = false
  editUserId.value = null
  Object.assign(userForm, { username: '', password: '', role: 'user' })
  userDialog.value = true
}

function showEditUserDialog(row) {
  isEdit.value = true
  editUserId.value = row.id
  Object.assign(userForm, { username: row.username, password: '', role: row.role })
  userDialog.value = true
}

async function handleSaveUser() {
  try {
    saving.value = true
    if (isEdit.value) {
      const body = { role: userForm.role }
      if (userForm.password) {
        body.password = userForm.password
      }
      await api.put(`/users/update/${editUserId.value}`, body)
      ElMessage.success('用户更新成功')
    } else {
      if (!userForm.password) {
        ElMessage.warning('请输入密码')
        saving.value = false
        return
      }
      await api.post('/users/create', userForm)
      ElMessage.success('用户创建成功')
    }
    userDialog.value = false
    loadUsers()
    loadLogs()
  } catch (e) {
    console.error(e)
  } finally {
    saving.value = false
  }
}

async function handleDeleteUser(row) {
  try {
    await ElMessageBox.confirm('确定要删除此用户吗？', '提示', { type: 'warning' })
    await api.delete(`/users/delete/${row.id}`)
    ElMessage.success('用户删除成功')
    loadUsers()
    loadLogs()
  } catch (e) {
    if (e !== 'cancel') console.error(e)
  }
}

function showPermissionDialog(row) {
  editUserId.value = row.id
  const perm = row.permissions || { all: false, databases: [], tables: [] }
  Object.assign(permissionForm, {
    all: perm.all || false,
    databases: perm.databases || [],
    tables: perm.tables || []
  })
  permissionDialog.value = true
}

async function handleSavePermission() {
  try {
    saving.value = true
    await api.put(`/users/permissions/${editUserId.value}`, { permissions: { ...permissionForm } })
    ElMessage.success('权限更新成功')
    permissionDialog.value = false
    loadUsers()
    loadLogs()
  } catch (e) {
    console.error(e)
  } finally {
    saving.value = false
  }
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN')
}
</script>

<style scoped>
.users-page {
  height: 100%;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.log-content {
  font-size: 12px;
}

.log-details {
  color: #999;
  margin-top: 5px;
}
</style>
