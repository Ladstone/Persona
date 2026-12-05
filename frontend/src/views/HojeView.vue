<script setup>
import { onMounted, ref } from 'vue'
import { api } from '@/api/client'

const status = ref('verificando...')

onMounted(async () => {
  try {
    const data = await api('/health')
    status.value = data.status
  } catch {
    status.value = 'backend fora do ar'
  }
})
</script>

<template>
  <section>
    <h1>Hoje</h1>
    <p>Backend: {{ status }}</p>
  </section>
</template>
