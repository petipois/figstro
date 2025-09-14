<template>
  <button 
    @click="resetCreditsHandler" 
    class="bg-orange-700 text-white rounded-md px-4 py-2 flex items-center justify-center"
    :disabled="loading"
  >
    <span v-if="!loading">Reset Credits</span>
    <span v-else>Redirecting...</span>
  </button>
</template>

<script setup lang="ts">
import { ref } from "vue";

const props = defineProps({
  userID: {
    type: String,
    required: true
  },
});

const loading = ref(false);

const resetCreditsHandler = async () => {
  loading.value = true;

  try {
    // 1️⃣ Call server endpoint to create Stripe Checkout session
    const res = await fetch("/api/stripe-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userID: props.userID })
    });

    const data = await res.json();

    if (data.url) {
      // 2️⃣ Redirect user to Stripe Checkout
      window.location.href = data.url;
    } else {
      console.error("No Stripe Checkout URL returned", data);
      loading.value = false;
    }
  } catch (err) {
    console.error("Stripe Checkout failed:", err);
    loading.value = false;
  }
};
</script>
