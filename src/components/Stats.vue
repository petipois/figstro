<script setup>
import { ref, onMounted } from "vue";

const count = ref(null);

onMounted(async () => {
  try {
    const res = await fetch("/api/user-count");
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.count === "number" && data.count > 0) count.value = data.count;
  } catch {
    /* stay hidden */
  }
});
</script>

<template>
  <Transition enter-from-class="opacity-0" enter-active-class="transition-opacity duration-500">
    <p v-if="count" class="inline-flex items-center gap-2 font-mono text-xs text-gray-500">
      <span class="relative flex h-2 w-2">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60"></span>
        <span class="relative inline-flex h-2 w-2 rounded-full bg-brand"></span>
      </span>
      {{ count.toLocaleString() }} developers signed up
    </p>
  </Transition>
</template>
