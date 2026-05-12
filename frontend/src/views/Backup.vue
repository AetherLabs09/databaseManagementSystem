<template>
  <div class="backup-page">
    <el-row :gutter="20">
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>创建备份</span>
          </template>
          <el-form label-width="100px">
            <el-form-item label="选择连接">
              <el-select v-model="backupConnection" placeholder="选择连接" style="width: 100%" @change="loadBackupTables">
                <el-option v-for="conn in store.connections" :key="conn.id" :label="conn.name" :value="conn.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="备份类型">
              <el-radio-group v-model="backupType">
                <el-radio label="full">整库备份</el-radio>
                <el-radio label="table">单表备份</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="选择表" v-if="backupType === 'table'">
              <el-select v-model="backupTable" placeholder="选择表" style="width: 100%">
                <el-option v-for="table in backupTables" :key="table" :label="table" :value="table" />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="createBackup" :loading="creating" :disabled="!backupConnection || (backupType === 'table' && !backupTable)">
                <el-icon><FolderAdd /></el-icon>
                创建备份
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>备份列表</span>
              <el-button size="small" @click="loadBackups">刷新</el-button>
            </div>
          </template>
          <el-table :data="backups" stripe max-height="400">
            <el-table-column prop="fileName" label="文件名" min-width="150" />
            <el-table-column prop="type" label="类型" width="80">
              <template #default="{ row }">
                <el-tag :type="row.type === 'full' ? 'primary' : 'success'">{{ row.type === 'full' ? '整库' : '单表' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="tableName" label="表名" width="100" />
            <el-table-column prop="size" label="大小" width="100">
              <template #default="{ row }">{{ formatSize(row.size) }}</template>
            </el-table-column>
            <el-table-column prop="createdAt" label="创建时间" width="160">
              <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="200">
              <template #default="{ row }">
                <el-button type="success" size="small" @click="restoreBackup(row)">恢复</el-button>
                <el-button type="default" size="small" @click="downloadBackup(row)">下载</el-button>
                <el-button type="danger" size="small" @click="deleteBackup(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api from '../utils/api'
import { useAppStore } from '../stores/app'

const store = useAppStore()

const backupConnection = ref(null)
const backupType = ref('full')
const backupTable = ref(null)
const backupTables = ref([])
const creating = ref(false)
const backups = ref([])

onMounted(() => {
  if (store.currentConnection) {
    backupConnection.value = store.currentConnection.id
    loadBackupTables()
  }
  loadBackups()
})

watch(backupConnection, () => {
  backupTable.value = null
  loadBackupTables()
})

async function loadBackupTables() {
  if (!backupConnection.value) return
  try {
    const data = await api.get(`/tables/list/${backupConnection.value}`)
    backupTables.value = data
  } catch (e) {
    backupTables.value = []
  }
}

async function loadBackups() {
  try {
    const data = await api.get('/backup/list')
    backups.value = data
  } catch (e) {
    backups.value = []
  }
}

async function createBackup() {
  creating.value = true
  try {
    const body = {
      type: backupType.value
    }
    if (backupType.value === 'table') {
      body.tableName = backupTable.value
    }
    await api.post(`/backup/create/${backupConnection.value}`, body)
    ElMessage.success('备份创建成功')
    loadBackups()
  } catch (e) {
    console.error(e)
  } finally {
    creating.value = false
  }
}

async function restoreBackup(row) {
  try {
    await ElMessageBox.confirm('确定要恢复此备份吗？这将覆盖当前数据！', '警告', { type: 'warning' })
    await api.post(`/backup/restore/${row.id}`)
    ElMessage.success('备份恢复成功')
  } catch (e) {
    if (e !== 'cancel') console.error(e)
  }
}

async function downloadBackup(row) {
  try {
    const url = `/api/backup/download/${row.id}`
    const token = localStorage.getItem('token')
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
    const blob = await response.blob()
    const downloadUrl = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = downloadUrl
    a.download = row.fileName
    a.click()
    window.URL.revokeObjectURL(downloadUrl)
  } catch (e) {
    ElMessage.error('下载失败')
  }
}

async function deleteBackup(row) {
  try {
    await ElMessageBox.confirm('确定要删除此备份吗？', '提示', { type: 'warning' })
    await api.delete(`/backup/delete/${row.id}`)
    ElMessage.success('备份删除成功')
    loadBackups()
  } catch (e) {
    if (e !== 'cancel') console.error(e)
  }
}

function formatSize(bytes) {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN')
}
</script>

<style scoped>
.backup-page {
  height: 100%;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
