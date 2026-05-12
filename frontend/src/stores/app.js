import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '../utils/api'

export const useAppStore = defineStore('app', () => {
  const currentConnection = ref(null)
  const connections = ref([])
  const tables = ref([])
  const currentTable = ref(null)
  const user = ref(JSON.parse(localStorage.getItem('user') || 'null'))

  async function loadConnections() {
    try {
      const data = await api.get('/connections')
      connections.value = data
    } catch (e) {
      console.error(e)
    }
  }

  async function connectDatabase(id) {
    try {
      await api.post(`/connections/${id}/connect`)
      const conn = connections.value.find(c => c.id === id)
      if (conn) {
        currentConnection.value = conn
      }
      await loadTables(id)
      return true
    } catch (e) {
      return false
    }
  }

  async function loadTables(connectionId) {
    try {
      const data = await api.get(`/tables/list/${connectionId}`)
      tables.value = data
    } catch (e) {
      tables.value = []
    }
  }

  function setCurrentTable(tableName) {
    currentTable.value = tableName
  }

  function setUser(userData) {
    user.value = userData
    localStorage.setItem('user', JSON.stringify(userData))
  }

  function logout() {
    user.value = null
    currentConnection.value = null
    currentTable.value = null
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }

  return {
    currentConnection,
    connections,
    tables,
    currentTable,
    user,
    loadConnections,
    connectDatabase,
    loadTables,
    setCurrentTable,
    setUser,
    logout
  }
})
