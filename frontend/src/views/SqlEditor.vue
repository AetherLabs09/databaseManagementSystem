<template>
  <div class="sql-editor-page">
    <el-row :gutter="20">
      <el-col :span="18">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>SQL编辑器</span>
              <div>
                <el-select v-model="selectedConnection" placeholder="选择连接" style="width: 200px; margin-right: 10px">
                  <el-option v-for="conn in store.connections" :key="conn.id" :label="conn.name" :value="conn.id" />
                </el-select>
                <el-button type="primary" @click="executeSql" :loading="executing" :disabled="!selectedConnection || !sqlText">
                  <el-icon><VideoPlay /></el-icon>
                  执行
                </el-button>
                <el-button @click="clearSql">清空</el-button>
                <el-button type="success" @click="showSaveTemplateDialog">保存为模板</el-button>
              </div>
            </div>
          </template>
          <div class="editor-container">
            <textarea v-model="sqlText" class="sql-textarea" placeholder="请输入SQL语句，多条语句用分号分隔"></textarea>
          </div>
          <div class="result-container" v-if="results.length > 0">
            <el-divider>执行结果</el-divider>
            <div v-for="(result, index) in results" :key="index" class="result-item">
              <div class="result-header">
                <span>SQL {{ index + 1 }}: {{ result.sql.substring(0, 50) }}{{ result.sql.length > 50 ? '...' : '' }}</span>
                <el-tag :type="result.success ? 'success' : 'danger'">{{ result.success ? '成功' : '失败' }}</el-tag>
              </div>
              <div v-if="result.success && result.rows && result.rows.length > 0" class="result-table">
                <el-table :data="result.rows" stripe max-height="300" size="small">
                  <el-table-column v-for="col in Object.keys(result.rows[0])" :key="col" :prop="col" :label="col" min-width="100" />
                </el-table>
                <div class="result-info">共 {{ result.rows.length }} 条记录</div>
              </div>
              <div v-else-if="result.success" class="result-info">
                影响行数: {{ result.changes || 0 }}
                <span v-if="result.insertId">, 插入ID: {{ result.insertId }}</span>
              </div>
              <div v-else class="result-error">{{ result.error }}</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card>
          <template #header>
            <span>SQL模板</span>
          </template>
          <div v-for="template in templates" :key="template.id" class="template-item">
            <div class="template-name">{{ template.name }}</div>
            <div class="template-desc">{{ template.description }}</div>
            <div class="template-actions">
              <el-button type="primary" size="small" @click="useTemplate(template)">使用</el-button>
              <el-button type="danger" size="small" @click="deleteTemplate(template.id)">删除</el-button>
            </div>
          </div>
          <el-empty v-if="templates.length === 0" description="暂无模板" />
        </el-card>
      </el-col>
    </el-row>

    <el-dialog v-model="saveTemplateDialog" title="保存SQL模板" width="400px">
      <el-form :model="templateForm" ref="templateFormRef" label-width="80px">
        <el-form-item label="模板名称" prop="name" :rules="[{ required: true, message: '请输入模板名称' }]">
          <el-input v-model="templateForm.name" placeholder="请输入模板名称" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="templateForm.description" type="textarea" placeholder="请输入描述" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="saveTemplateDialog = false">取消</el-button>
        <el-button type="primary" @click="saveTemplate">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import api from '../utils/api'
import { useAppStore } from '../stores/app'

const store = useAppStore()
const selectedConnection = ref(null)
const sqlText = ref('')
const results = ref([])
const executing = ref(false)
const templates = ref([])
const saveTemplateDialog = ref(false)
const templateForm = reactive({ name: '', description: '' })

onMounted(() => {
  if (store.currentConnection) {
    selectedConnection.value = store.currentConnection.id
  }
  loadTemplates()
})

async function loadTemplates() {
  try {
    const data = await api.get('/sql/templates')
    templates.value = data
  } catch (e) {
    console.error(e)
  }
}

async function executeSql() {
  if (!sqlText.value.trim()) return
  executing.value = true
  try {
    const data = await api.post(`/sql/execute/${selectedConnection.value}`, { sql: sqlText.value })
    results.value = data.results
    ElMessage.success('SQL执行完成')
  } catch (e) {
    console.error(e)
  } finally {
    executing.value = false
  }
}

function clearSql() {
  sqlText.value = ''
  results.value = []
}

function showSaveTemplateDialog() {
  if (!sqlText.value.trim()) {
    ElMessage.warning('请先输入SQL语句')
    return
  }
  templateForm.name = ''
  templateForm.description = ''
  saveTemplateDialog.value = true
}

async function saveTemplate() {
  if (!templateForm.name) {
    ElMessage.warning('请输入模板名称')
    return
  }
  try {
    await api.post('/sql/templates', {
      name: templateForm.name,
      sql: sqlText.value,
      description: templateForm.description
    })
    ElMessage.success('模板保存成功')
    saveTemplateDialog.value = false
    loadTemplates()
  } catch (e) {
    console.error(e)
  }
}

function useTemplate(template) {
  sqlText.value = template.sql
}

async function deleteTemplate(id) {
  try {
    await api.delete(`/sql/templates/${id}`)
    ElMessage.success('模板删除成功')
    loadTemplates()
  } catch (e) {
    console.error(e)
  }
}
</script>

<style scoped>
.sql-editor-page {
  height: 100%;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.editor-container {
  margin-bottom: 20px;
}

.sql-textarea {
  width: 100%;
  height: 200px;
  padding: 15px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 14px;
  line-height: 1.5;
  resize: vertical;
  outline: none;
}

.sql-textarea:focus {
  border-color: #409eff;
}

.result-container {
  margin-top: 20px;
}

.result-item {
  margin-bottom: 20px;
  padding: 15px;
  background: #f5f7fa;
  border-radius: 4px;
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
  font-weight: bold;
}

.result-table {
  margin-top: 10px;
}

.result-info {
  margin-top: 10px;
  color: #666;
}

.result-error {
  color: #f56c6c;
  margin-top: 10px;
}

.template-item {
  padding: 10px;
  border-bottom: 1px solid #ebeef5;
}

.template-name {
  font-weight: bold;
  margin-bottom: 5px;
}

.template-desc {
  font-size: 12px;
  color: #999;
  margin-bottom: 8px;
}

.template-actions {
  display: flex;
  gap: 5px;
}
</style>
