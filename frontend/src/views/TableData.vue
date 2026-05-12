<template>
  <div class="table-data-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>数据表数据管理</span>
          <div>
            <el-select v-model="selectedConnection" placeholder="选择连接" style="width: 200px; margin-right: 10px" @change="handleConnectionChange">
              <el-option v-for="conn in store.connections" :key="conn.id" :label="conn.name" :value="conn.id" />
            </el-select>
            <el-select v-model="selectedTable" placeholder="选择表" style="width: 200px; margin-right: 10px" @change="loadData">
              <el-option v-for="table in tables" :key="table" :label="table" :value="table" />
            </el-select>
            <el-button type="primary" @click="showAddRowDialog" :disabled="!selectedTable">
              <el-icon><Plus /></el-icon>
              新增
            </el-button>
            <el-button type="danger" @click="handleBatchDelete" :disabled="selectedRows.length === 0">批量删除</el-button>
          </div>
        </div>
      </template>

      <div class="filter-bar" v-if="schema.length > 0">
        <span>筛选条件：</span>
        <el-input v-for="col in schema.slice(0, 5)" :key="col.name" v-model="filters[col.name]" :placeholder="`按${col.name}筛选`" style="width: 150px; margin-right: 10px" clearable @clear="loadData" @keyup.enter="loadData" />
        <el-button type="primary" size="small" @click="loadData">搜索</el-button>
      </div>

      <el-table :data="tableData" stripe @selection-change="handleSelectionChange" v-loading="loading" max-height="500">
        <el-table-column type="selection" width="50" />
        <el-table-column v-for="col in schema" :key="col.name" :prop="col.name" :label="col.name" min-width="120">
          <template #default="{ row }">
            <span v-if="row[col.name] === null" class="null-value">NULL</span>
            <span v-else>{{ row[col.name] }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="showEditRowDialog(row)">编辑</el-button>
            <el-button type="danger" size="small" @click="handleDeleteRow(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.pageSize"
        :page-sizes="[10, 20, 50, 100]"
        :total="pagination.total"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="loadData"
        @current-change="loadData"
        style="margin-top: 20px; justify-content: flex-end"
      />
    </el-card>

    <el-dialog v-model="rowDialog" :title="isEdit ? '编辑数据' : '新增数据'" width="600px">
      <el-form :model="rowForm" ref="rowFormRef" label-width="120px">
        <el-form-item v-for="col in editableColumns" :key="col.name" :label="col.name">
          <el-input v-model="rowForm[col.name]" :placeholder="`请输入${col.name}`" :disabled="col.primaryKey && isEdit" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="rowDialog = false">取消</el-button>
        <el-button type="primary" @click="handleSaveRow" :loading="saving">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api from '../utils/api'
import { useAppStore } from '../stores/app'

const store = useAppStore()
const selectedConnection = ref(null)
const selectedTable = ref(null)
const tables = ref([])
const schema = ref([])
const tableData = ref([])
const loading = ref(false)
const saving = ref(false)
const selectedRows = ref([])
const filters = reactive({})
const rowDialog = ref(false)
const isEdit = ref(false)
const rowForm = reactive({})
const editWhere = ref({})

const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0
})

const editableColumns = computed(() => {
  return schema.value.filter(col => !col.autoIncrement)
})

onMounted(() => {
  if (store.currentConnection) {
    selectedConnection.value = store.currentConnection.id
    loadTables()
  }
})

watch(selectedConnection, () => {
  selectedTable.value = null
  tableData.value = []
  schema.value = []
})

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

async function loadData() {
  if (!selectedConnection.value || !selectedTable.value) return
  loading.value = true
  try {
    const params = {
      page: pagination.page,
      pageSize: pagination.pageSize,
      ...filters
    }
    const data = await api.get(`/data/query/${selectedConnection.value}/${selectedTable.value}`, { params })
    tableData.value = data.data
    pagination.total = data.total
    await loadSchema()
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

async function loadSchema() {
  try {
    const data = await api.get(`/tables/schema/${selectedConnection.value}/${selectedTable.value}`)
    schema.value = data
  } catch (e) {
    schema.value = []
  }
}

function handleSelectionChange(rows) {
  selectedRows.value = rows
}

function showAddRowDialog() {
  isEdit.value = false
  schema.value.forEach(col => {
    rowForm[col.name] = col.defaultValue || null
  })
  rowDialog.value = true
}

function showEditRowDialog(row) {
  isEdit.value = true
  editWhere.value = {}
  schema.value.forEach(col => {
    rowForm[col.name] = row[col.name]
    if (col.primaryKey) {
      editWhere.value[col.name] = row[col.name]
    }
  })
  rowDialog.value = true
}

async function handleSaveRow() {
  try {
    saving.value = true
    if (isEdit.value) {
      await api.put(`/data/update/${selectedConnection.value}/${selectedTable.value}`, {
        data: { ...rowForm },
        where: editWhere.value
      })
      ElMessage.success('更新成功')
    } else {
      await api.post(`/data/insert/${selectedConnection.value}/${selectedTable.value}`, rowForm)
      ElMessage.success('添加成功')
    }
    rowDialog.value = false
    loadData()
  } catch (e) {
    console.error(e)
  } finally {
    saving.value = false
  }
}

async function handleDeleteRow(row) {
  try {
    await ElMessageBox.confirm('确定要删除此行数据吗？', '提示', { type: 'warning' })
    const where = {}
    schema.value.forEach(col => {
      if (col.primaryKey) {
        where[col.name] = row[col.name]
      }
    })
    await api.delete(`/data/delete/${selectedConnection.value}/${selectedTable.value}`, { data: { where } })
    ElMessage.success('删除成功')
    loadData()
  } catch (e) {
    if (e !== 'cancel') console.error(e)
  }
}

async function handleBatchDelete() {
  try {
    await ElMessageBox.confirm(`确定要删除选中的 ${selectedRows.value.length} 行数据吗？`, '提示', { type: 'warning' })
    const rows = selectedRows.value.map(row => {
      const where = {}
      schema.value.forEach(col => {
        if (col.primaryKey) {
          where[col.name] = row[col.name]
        }
      })
      return where
    })
    await api.post(`/data/batch-delete/${selectedConnection.value}/${selectedTable.value}`, { rows })
    ElMessage.success('批量删除成功')
    loadData()
  } catch (e) {
    if (e !== 'cancel') console.error(e)
  }
}
</script>

<style scoped>
.table-data-page {
  height: 100%;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.filter-bar {
  margin-bottom: 15px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.null-value {
  color: #999;
  font-style: italic;
}
</style>
