import { createRouter, createWebHistory } from 'vue-router'
import Login from '../views/Login.vue'
import Layout from '../views/Layout.vue'
import Connections from '../views/Connections.vue'
import Database from '../views/Database.vue'
import TableData from '../views/TableData.vue'
import SqlEditor from '../views/SqlEditor.vue'
import ImportExport from '../views/ImportExport.vue'
import Backup from '../views/Backup.vue'
import Users from '../views/Users.vue'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: Login
  },
  {
    path: '/',
    component: Layout,
    redirect: '/connections',
    children: [
      {
        path: 'connections',
        name: 'Connections',
        component: Connections,
        meta: { title: '数据库连接' }
      },
      {
        path: 'database',
        name: 'Database',
        component: Database,
        meta: { title: '数据库管理' }
      },
      {
        path: 'table-data',
        name: 'TableData',
        component: TableData,
        meta: { title: '数据管理' }
      },
      {
        path: 'sql-editor',
        name: 'SqlEditor',
        component: SqlEditor,
        meta: { title: 'SQL编辑器' }
      },
      {
        path: 'import-export',
        name: 'ImportExport',
        component: ImportExport,
        meta: { title: '导入导出' }
      },
      {
        path: 'backup',
        name: 'Backup',
        component: Backup,
        meta: { title: '备份恢复' }
      },
      {
        path: 'users',
        name: 'Users',
        component: Users,
        meta: { title: '用户管理' }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token')
  if (to.path !== '/login' && !token) {
    next('/login')
  } else {
    next()
  }
})

export default router
