<script setup>
import { ref, onMounted } from 'vue';

const userCount = ref(null);
const loading = ref(true);

const fetchUserCount = async () => {
  try {
    const response = await fetch('/api/user-count');
    if (!response.ok) throw new Error('Failed to fetch user count');
    
    const data = await response.json();
    userCount.value = data.count;
  } catch (error) {
    console.error('Error fetching user count:', error);
    // Fallback static number if API is down or in local dev without keys
    userCount.value = 154; 
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  fetchUserCount();
});
</script>

<template>
  <div class="mt-8 flex flex-col items-center justify-center">
    <div class="inline-flex items-center gap-2 bg-[#FF5D01]/10 px-4 py-2 rounded-full border border-[#FF5D01]/20">
      <span class="relative flex h-2 w-2">
        <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF5D01] opacity-75"></span>
        <span class="relative inline-flex rounded-full h-2 w-2 bg-[#FF5D01]"></span>
      </span>
      
      <span class="font-mono text-xs text-gray-600">
        <span v-if="loading" class="animate-pulse">Loading community stats...</span>
        <span v-else>
          Join <strong class="text-gray-900 font-bold">{{ userCount }}</strong> developers converting designs today
        </span>
      </span>
    </div>
  </div>
</template>