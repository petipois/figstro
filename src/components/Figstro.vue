<template>
  <section class="w-full max-w-6xl mx-auto py-8 space-y-6 text-left">
    <!-- Figma file URL -->
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">Figma File URL</label>
      <input 
        type="text" 
        v-model="figmaURL"
        placeholder="Enter your Figma file URL"
        class="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500" 
      />
    </div>

    <!-- Send Figma button -->
    <div class="flex justify-center">
      <button 
        @click="sendFigma" 
        :disabled="loading || !figmaURL.trim()"
        class="bg-orange-500 hover:bg-orange-600 text-white font-semibold py-3 px-6 rounded-lg transition-all duration-200 shadow-md transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {{ loading ? "Processing..." : "Preview & Generate" }}
      </button>
    </div>

    <!-- Progress bar -->
    <div v-if="loading" class="w-full mt-4">
      <div class="bg-gray-200 rounded-full h-2 overflow-hidden">
        <div class="bg-orange-500 h-full transition-all duration-500" :style="{ width: progress + '%' }"></div>
      </div>
    </div>

    <!-- Countdown & Refresh -->
    <div v-if="generateData || error" class="mt-4 flex items-center justify-between bg-gray-50 p-3 rounded-lg border">
      <div class="text-gray-700">
        Redirecting in <span class="font-semibold">{{ countdown }}</span> second{{ countdown !== 1 ? 's' : '' }}...
      </div>
      <button @click="redirectNow"
        class="bg-blue-500 hover:bg-blue-600 text-white py-1 px-3 rounded transition-colors duration-200">
        Refresh Now
      </button>
    </div>

    

    <!-- Error -->
    <div v-if="error" class="bg-red-50 border border-red-200 rounded-lg p-4">
      <p class="text-red-700 font-medium">❌ Error</p>
      <p class="text-red-600">{{ error }}</p>
    </div>

    <!-- Stats panel -->
    <div v-if="generateData" class="mb-6 p-6 bg-white rounded-lg shadow-lg">
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <div class="text-center">
          <div class="text-2xl font-bold text-orange-600">{{ generateData.generationStats?.totalFrames || 0 }}</div>
          <div class="text-sm text-gray-600">Total Frames</div>
        </div>
        <div class="text-center">
          <div class="text-2xl font-bold text-green-600">{{ generateData.totalComponents || 0 }}</div>
          <div class="text-sm text-gray-600">Components Generated</div>
        </div>
        <div class="text-center">
          <div class="text-2xl font-bold text-blue-600">{{ generateData.generationStats?.skippedFrames || 0 }}</div>
          <div class="text-sm text-gray-600">Frames Skipped</div>
        </div>
        <div class="text-center">
          <div class="text-2xl font-bold text-purple-600">{{ getUniqueComponentTypes() }}</div>
          <div class="text-sm text-gray-600">Component Types</div>
        </div>
      </div>
    </div>
<!-- Figma preview iframe -->
    <div v-if="generateData" class="mt-6">
      <iframe 
        :src="`https://www.figma.com/embed?embed_host=astra&url=${encodeURIComponent(figmaURL)}`"
        class="w-full h-[600px] rounded-lg shadow-md border" 
        allowfullscreen
      >
      </iframe>
    </div>
    <!-- index.astro preview -->
    <div v-if="generateData && generateData.indexFile" class="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200 relative">
      <h3 class="font-bold text-lg mb-2 text-blue-900">📋 Complete index.astro File</h3>
      <p class="text-blue-700 mb-3">Copy this complete Astro page that imports all your generated components:</p>
      <pre class="bg-white p-4 rounded border overflow-x-auto text-sm"><code>{{ generateData.indexFile }}</code></pre>
      <button 
        @click="copyToClipboard(generateData.indexFile)"
        class="absolute top-2 right-2 bg-blue-500 hover:bg-blue-600 text-white py-1 px-3 rounded text-sm transition-colors duration-200"
      >
        Copy All
      </button>
    </div>

    <!-- Components grid -->
    <h3 v-if="generateData && generateData.sections?.length" class="text-2xl font-bold mb-4 text-gray-900">Generated Components</h3>
    <div v-if="generateData && generateData.sections?.length" class="grid grid-cols-1 md:grid-cols-2 gap-6" id="sectionsContainer">
      <div 
        v-for="section in generateData.sections" 
        :key="section.id"
        class="p-6 border border-gray-200 rounded-lg shadow-sm bg-white hover:shadow-md transition-shadow duration-200"
      >
        <div class="flex items-center justify-between mb-4">
          <div>
            <h4 class="text-lg font-semibold text-gray-900">{{ section.componentName }}.astro</h4>
            <span 
              class="text-sm px-2 py-1 rounded-full"
              :class="getTypeClasses(section.componentType)"
            >
              {{ section.componentType }}
            </span>
          </div>
          <div class="text-sm text-gray-500">
            {{ section.texts?.length || 0 }} text{{ (section.texts?.length || 0) !== 1 ? 's' : '' }} found
          </div>
        </div>

        <!-- Extracted texts -->
        <div v-if="section.texts?.length" class="mb-4">
          <p class="text-sm font-medium text-gray-700 mb-2">Extracted Text:</p>
          <div class="text-xs text-gray-600 bg-gray-50 p-2 rounded max-h-20 overflow-y-auto">
            <span 
              v-for="(text, index) in section.texts" 
              :key="index" 
              class="inline-block bg-white px-2 py-1 rounded mr-1 mb-1 border"
            >
              {{ text }}
            </span>
          </div>
        </div>

        <!-- Component code -->
        <div class="mb-4">
          <p class="text-sm font-medium text-gray-700 mb-2">Generated Code:</p>
          <pre class="bg-gray-50 p-3 rounded text-xs overflow-x-auto max-h-64 overflow-y-auto border"><code>{{ section.code }}</code></pre>
        </div>

        <!-- Copy button -->
        <button 
          @click="copyComponent(section)"
          class="w-full bg-orange-500 hover:bg-orange-600 text-white py-2 px-4 rounded transition-colors duration-200 font-medium"
        >
          Copy Component Code
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, onUnmounted } from "vue"
import { updateCredits } from "@/lib/appwrite"

const props = defineProps({ userID: String })
const reloadPage = "converter"
const loading = ref(false)
const error = ref(null)
const generateData = ref(null)
const progress = ref(0)
const figmaURL = ref("")

// Countdown state
const countdown = ref(10)
let countdownInterval = null

const sendFigma = async () => {
  if (!figmaURL.value.trim()) {
    error.value = "Please enter a valid Figma URL"
    return
  }
  loading.value = true
  error.value = null
  generateData.value = null
  progress.value = 0

  try {
    if (!props.userID) throw new Error("User not authenticated")

    // Update credits
    progress.value = 10
     await updateCredits(props.userID) 

    progress.value = 25
    await new Promise(r => setTimeout(r, 300)) // simulate processing

    // Step 1: Convert Figma URL to processed frames
    progress.value = 40
    const convertFormData = new FormData()
    convertFormData.append('figmaURL', figmaURL.value)

    const convertRes = await fetch("/api/convert", {
      method: "POST",
      body: convertFormData
    })

    const convertData = await convertRes.json()
    if (!convertRes.ok || !convertData.success) {
      throw new Error(convertData.message || "Failed to process Figma file")
    }

    // Step 2: Generate components from processed frames
    progress.value = 70
    const generateRes = await fetch("/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        figmaURL: figmaURL.value,
        fileKey: convertData.fileKey,
        processedFrames: convertData.processedFrames,
        totalFrames: convertData.totalFrames,
        timestamp: convertData.timestamp,
        success: true
      })
    })

    const generateData_result = await generateRes.json()
    if (!generateRes.ok || !generateData_result.success) {
      throw new Error(generateData_result.message || "Failed to generate components")
    }

    generateData.value = generateData_result
    progress.value = 100

    // Start countdown
    startCountdown()
  } catch (err) {
    error.value = err.message || "Unknown error"
    startCountdown()
  } finally {
    loading.value = false
  }
}

// Countdown functions
const startCountdown = () => {
  clearInterval(countdownInterval)
  countdown.value = 60
  countdownInterval = setInterval(() => {
    if (countdown.value > 0) {
      countdown.value--
    } else {
      redirectNow()
    }
  }, 1000)
}

const redirectNow = () => {
  clearInterval(countdownInterval)
  window.location.href = reloadPage
}

// Helper functions
const getColorForType = (type) => {
  const colors = {
    Navbar: "blue",
    Hero: "purple",
    Footer: "gray",
    AboutUs: "green",
    Newsletter: "yellow",
    Blog: "indigo",
    Testimonial: "pink",
    Gallery: "cyan",
    CTA: "orange",
    Card: "slate"
  }
  return colors[type] || "gray"
}

const getTypeClasses = (type) => {
  const color = getColorForType(type)
  return `bg-${color}-100 text-${color}-800`
}

const getUniqueComponentTypes = () => {
  if (!generateData.value?.sections) return 0
  return new Set(generateData.value.sections.map(s => s.componentType)).size
}

const copyToClipboard = async (text) => {
  try {
    await navigator.clipboard.writeText(text)
    alert("Copied to clipboard!")
  } catch {
    // Fallback for older browsers
    const textArea = document.createElement('textarea')
    textArea.value = text
    document.body.appendChild(textArea)
    textArea.select()
    document.execCommand('copy')
    document.body.removeChild(textArea)
    alert("Copied to clipboard!")
  }
}

const copyComponent = async (section) => {
  try {
    await navigator.clipboard.writeText(section.code)
    alert(`Copied ${section.componentName}.astro!`)
  } catch {
    // Fallback for older browsers
    const textArea = document.createElement('textarea')
    textArea.value = section.code
    document.body.appendChild(textArea)
    textArea.select()
    document.execCommand('copy')
    document.body.removeChild(textArea)
    alert(`Copied ${section.componentName}.astro!`)
  }
}

// Cleanup on component unmount
onUnmounted(() => {
  if (countdownInterval) {
    clearInterval(countdownInterval)
  }
})
</script>