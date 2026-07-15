<template>
  <button
    @click="resetCreditsHandler"
    class="bg-[#FF5D01] hover:bg-[#e05300] text-white rounded-md px-4 py-2 flex items-center justify-center font-semibold text-sm transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
    :disabled="loading"
  >
    <span v-if="!loading">Reset Credits</span>
    <span v-else>Redirecting...</span>
  </button>
</template>

<script setup lang="ts">
import { ref } from "vue";

const props = defineProps({
  userID: { type: String, required: true },
  email: {type: String, required:true}
});

const loading = ref(false);

const resetCreditsHandler = async () => {
  loading.value = true;

  try {
    // Call the Stripe Checkout session endpoint
    const res = await fetch("/api/stripe-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userID: props.userID, email: props.email }),
    });

    const data = await res.json();

    if (data.url) {
      // Redirect to Stripe Checkout
      window.location.href = data.url;
    } else {
      console.error("No Checkout URL returned:", data);
      loading.value = false;
    }
  } catch (err) {
    console.error("Stripe Checkout failed:", err);
    loading.value = false;
  }
};
</script>