import { createRouter, createWebHistory } from 'vue-router'
import HojeView from '@/views/HojeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [{ path: '/', name: 'hoje', component: HojeView }],
})

export default router
