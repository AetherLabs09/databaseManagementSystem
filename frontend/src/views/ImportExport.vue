<template>
  <div class="import-export-page">
    <el-row :gutter="20">
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>数据导出</span>
          </template>
          <el-form label-width="100px">
            <el-form-item label="选择连接">
              <el-select v-model="exportConnection" placeholder="选择连接" style="width: 100%">
                <el-option v-for="conn in store.connections" :key="conn.id" :label="conn.name" :value="conn.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="选择表">
              <el-select v-model="exportTable" placeholder="选择表" style="width: 100%" @change="loadExportSchema">
                <el-option v-for="table in exportTables" :key="table" :label="table" :value="table" />
              </el-select>
            </el-form-item>
            <el-form-item label="导出格式">
              <el-radio-group v-model="exportFormat">
                <el-radio label="excel">Excel</el-radio>
                <el-radio label="csv">CSV</el-radio>
                <el-radio label="sql">SQL脚本</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="handleExport" :loading="exporting" :disabled="!exportConnection || !exportTable">
                <el-icon><Download /></el-icon>
                导出数据
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>数据导入</span>
          </template>
          <el-form label-width="100px">
            <el-form-item label="选择连接">
              <el-select v-model="importConnection" placeholder="选择连接" style="width: 100%" @change="loadImportTables">
                <el-option v-for="conn in store.connections" :key="conn.id" :label="conn.name" :value="conn.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="选择表">
              <el-select v-model="importTable" placeholder="选择表" style="width: 100%">
                <el-option v-for="table in importTables" :key="table" :label="table" :value="table" />
              </el-select>
            </el-form-item>
            <el-form-item label="导入类型">
              <el-radio-group v-model="importType">
                <el-radio label="excel">Excel</el-radio>
                <el-radio label="csv">CSV</el-radio>
                <el-radio label="sql">SQL脚本</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="选择文件">
              <el-upload
                ref="uploadRef"
                :action="uploadUrl"
                :headers="uploadHeaders"
                :on-success="handleUploadSuccess"
                :on-error="handleUploadError"
                :show-file-list="false"
                :auto-upload="false"
                :on-change="handleFileChange"
              >
                <el-button type="primary">选择文件</el-button>
                <template #tip>
                  <div class="el-upload__tip" v-if="selectedFile">已选择: {{ selectedFile.name }}</div>
                </template>
              </el-upload>
            </el-form-item>
            <el-form-item>
              <el-button type="success" @click="handleImport" :loading="importing" :disabled="!importConnection || !selectedFile || (importType !== 'sql' && !importTable)">
                <el-icon><Upload /></el-icon>
                导入数据
              </el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../utils/api'
import { useAppStore } from '../stores/app'

const store = useAppStore()

const exportConnection = ref(null)
const exportTable = ref(null)
const exportTables = ref([])
const exportFormat = ref('excel')
const exporting = ref(false)

const importConnection = ref(null)
const importTable = ref(null)
const importTables = ref([])
const importType = ref('excel')
const importing = ref(false)
const selectedFile = ref(null)
const uploadRef = ref()

const uploadUrl = computed(() => {
  if (!importConnection.value) return ''
  if (importType.value === 'sql') {
    return `/api/import-export/import/sql/${importConnection.value}`
  }
  return `/api/import-export/import/${importType.value}/${importConnection.value}/${importTable.value}`
})

const uploadHeaders = computed(() => {
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
})

onMounted(() => {
  if (store.currentConnection) {
    exportConnection.value = store.currentConnection.id
    importConnection.value = store.currentConnection.id
    loadExportTables()
    loadImportTables()
  }
})

watch(exportConnection, () => {
  exportTable.value = null
  loadExportTables()
})

watch(importConnection, () => {
  importTable.value = null
  loadImportTables()
})

async function loadExportTables() {
  if (!exportConnection.value) return
  try {
    const data = await api.get(`/tables/list/${exportConnection.value}`)
    exportTables.value = data
  } catch (e) {
    exportTables.value = []
  }
}

async function loadImportTables() {
  if (!importConnection.value) return
  try {
    const data = await api.get(`/tables/list/${importConnection.value}`)
    importTables.value = data
  } catch (e) {
    importTables.value = []
  }
}

async function loadExportSchema() {}

async function handleExport() {
  exporting.value = true
  try {
    const url = `/api/import-export/export/${exportFormat.value}/${exportConnection.value}/${exportTable.value}`
    const response = await fetch(url, {
      headers: uploadHeaders.value
    })
    const blob = await response.blob()
    const downloadUrl = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = downloadUrl
    a.download = `${exportTable.value}.${exportFormat.value === 'excel' ? 'xlsx' : exportFormat.value}`
    a.click()
    window.URL.revokeObjectURL(downloadUrl)
    ElMessage.success('导出成功')
  } catch (e) {
    ElMessage.error('导出失败')
  } finally {
    exporting.value = false
  }
}

function handleFileChange(file) {
  selectedFile.value = file.raw
}

async function handleImport() {
  if (!selectedFile.value) {
    ElMessage.warning('请选择文件')
    return
  }
  importing.value = true
  try {
    const formData = new FormData()
    formData.append('file', selectedFile.value)
    
    let url
    if (importType.value === 'sql') {
      url = `/api/import-export/import/sql/${importConnection.value}`
    } else {
      if (!importTable.value) {
        ElMessage.warning('请选择目标表')
        importing.value = false
        return
      }
      url = `/api/import-export/import/${importType.value}/${importConnection.value}/${importTable.value}`
    }
    
    const response = await fetch(url, {
      method: 'POST',
      headers: uploadHeaders.value,
      body: formData
    })
    const result = await response.json()
    if (result.success) {
      ElMessage.success(result.message)
    } else {
      ElMessage.error(result.error || '导入失败')
    }
    selectedFile.value = null
  } catch (e) {
    ElMessage.error('导入失败')
  } finally {
    importing.value = false
  }
}

function handleUploadSuccess(response) {
  if (response.success) {
    ElMessage.success(response.message)
  } else {
    ElMessage.error(response.error || '导入失败')
  }
  importing.value = false
  selectedFile.value = null
}

function handleUploadError() {
  ElMessage.error('导入失败')
  importing.value = false
}
</script>

<style scoped>
.import-export-page {
  height: 100%;
}
</style>
