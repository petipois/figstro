<template>
  <section class="w-full max-w-6xl mx-auto py-8 space-y-6 text-left">
    <!-- Header -->
    <div class="text-center mb-8">
      <h1 class="text-3xl font-bold text-gray-900 mb-2">Figma to Astro Converter</h1>
      <p class="text-gray-600">Transform your Figma designs into production-ready Astro components</p>
    </div>

    <!-- Input Section -->
    <div class="bg-white rounded-lg shadow-md p-6">
      <label class="block text-sm font-medium text-gray-700 mb-2">
        Figma File URL
        <span class="text-red-500">*</span>
      </label>
      <div class="flex gap-3">
        <input 
          type="text" 
          v-model="figmaURL"
          placeholder="https://www.figma.com/file/..."
          class="flex-1 px-4 py-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-colors"
          :class="{ 'border-red-300': urlError }"
          @input="validateURL"
        />
        <button 
          @click="sendFigma" 
          :disabled="loading || !isValidURL || !figmaURL.trim()"
          class="bg-orange-500 hover:bg-orange-600 text-white font-semibold py-3 px-6 rounded-lg transition-all duration-200 shadow-md transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
        >
          {{ loading ? "Processing..." : "Convert Design" }}
        </button>
      </div>
      <div v-if="urlError" class="mt-2 text-sm text-red-600">
        {{ urlError }}
      </div>
      <div class="mt-2 text-sm text-gray-500">
        Make sure your Figma file is public or accessible with the configured token
      </div>
    </div>

    <!-- Progress Section -->
    <div v-if="loading" class="bg-white rounded-lg shadow-md p-6">
      <div class="mb-4">
        <div class="flex justify-between text-sm font-medium text-gray-700 mb-2">
          <span>{{ currentStep }}</span>
          <span>{{ Math.round(progress) }}%</span>
        </div>
        <div class="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
          <div 
            class="bg-gradient-to-r from-orange-500 to-orange-600 h-full transition-all duration-500 ease-out"
            :style="{ width: progress + '%' }"
          ></div>
        </div>
      </div>
      <div class="text-sm text-gray-600">
        {{ progressMessage }}
      </div>
    </div>

    <!-- Success/Error Messages -->
    <div v-if="successMessage" class="bg-green-50 border border-green-200 rounded-lg p-4">
      <div class="flex items-center">
        <svg class="w-5 h-5 text-green-600 mr-2" fill="currentColor" viewBox="0 0 20 20">
          <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"></path>
        </svg>
        <p class="text-green-700 font-medium">{{ successMessage }}</p>
      </div>
    </div>

    <div v-if="error" class="bg-red-50 border border-red-200 rounded-lg p-4">
      <div class="flex items-start">
        <svg class="w-5 h-5 text-red-600 mr-2 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
          <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"></path>
        </svg>
        <div>
          <p class="text-red-700 font-medium">Error</p>
          <p class="text-red-600 mt-1">{{ error }}</p>
          <button 
            v-if="canRetry"
            @click="retryOperation"
            class="mt-3 text-sm bg-red-100 hover:bg-red-200 text-red-700 py-1 px-3 rounded transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    </div>

    <!-- Auto-refresh notification -->
    <div v-if="showCountdown && (generateData || error)" class="bg-blue-50 border border-blue-200 rounded-lg p-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center text-blue-700">
          <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
          </svg>
          Page will refresh in <span class="font-semibold">{{ countdown }}</span> second{{ countdown !== 1 ? 's' : '' }}
        </div>
        <div class="flex gap-2">
          <button 
            @click="stopCountdown"
            class="text-sm bg-blue-100 hover:bg-blue-200 text-blue-700 py-1 px-3 rounded transition-colors"
          >
            Cancel
          </button>
          <button 
            @click="redirectNow"
            class="text-sm bg-blue-500 hover:bg-blue-600 text-white py-1 px-3 rounded transition-colors"
          >
            Refresh Now
          </button>
        </div>
      </div>
    </div>

    <!-- Generation Stats -->
    <div v-if="generateData?.generationStats" class="bg-white rounded-lg shadow-md p-6">
      <h3 class="text-lg font-semibold text-gray-900 mb-4">Generation Summary</h3>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div class="text-center p-4 bg-orange-50 rounded-lg">
          <div class="text-2xl font-bold text-orange-600">{{ generateData.generationStats.totalFrames || 0 }}</div>
          <div class="text-sm text-gray-600">Total Frames</div>
        </div>
        <div class="text-center p-4 bg-green-50 rounded-lg">
          <div class="text-2xl font-bold text-green-600">{{ generateData.totalComponents || 0 }}</div>
          <div class="text-sm text-gray-600">Components</div>
        </div>
        <div class="text-center p-4 bg-blue-50 rounded-lg">
          <div class="text-2xl font-bold text-blue-600">{{ generateData.generationStats.skippedFrames || 0 }}</div>
          <div class="text-sm text-gray-600">Skipped</div>
        </div>
        <div class="text-center p-4 bg-purple-50 rounded-lg">
          <div class="text-2xl font-bold text-purple-600">{{ getUniqueComponentTypes() }}</div>
          <div class="text-sm text-gray-600">Types</div>
        </div>
      </div>
    </div>

    <!-- Figma Preview -->
    <div v-if="generateData && figmaURL" class="bg-white rounded-lg shadow-md p-6">
      <h3 class="text-lg font-semibold text-gray-900 mb-4">Original Figma Design</h3>
      <iframe 
        :src="`https://www.figma.com/embed?embed_host=astra&url=${encodeURIComponent(figmaURL)}`"
        class="w-full h-[600px] rounded-lg border shadow-inner" 
        allowfullscreen
        loading="lazy"
      ></iframe>
    </div>

    <!-- Complete Astro File -->
    <div v-if="generateData?.indexFile" class="bg-white rounded-lg shadow-md p-6">
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-lg font-semibold text-gray-900">Complete index.astro File</h3>
        <button 
          @click="copyToClipboard(generateData.indexFile, 'Complete Astro file')"
          class="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded transition-colors text-sm font-medium"
        >
          Copy All
        </button>
      </div>
      <p class="text-gray-600 mb-4">Ready-to-use Astro page with all your components:</p>
      <div class="bg-gray-50 rounded-lg p-4 max-h-96 overflow-auto">
        <pre class="text-sm text-gray-800 whitespace-pre-wrap"><code>{{ generateData.indexFile }}</code></pre>
      </div>
    </div>

    <!-- Component Downloads -->
    <div v-if="generateData?.sections?.length" class="bg-white rounded-lg shadow-md p-6">
      <div class="flex items-center justify-between mb-6">
        <h3 class="text-xl font-bold text-gray-900">Generated Components ({{ generateData.sections.length }})</h3>
        <button 
          @click="downloadAllComponents"
          class="bg-green-500 hover:bg-green-600 text-white py-2 px-4 rounded transition-colors font-medium flex items-center"
        >
          <svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
          </svg>
          Download All
        </button>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div 
          v-for="section in generateData.sections" 
          :key="section.id"
          class="border border-gray-200 rounded-lg overflow-hidden hover:shadow-lg transition-shadow"
        >
          <!-- Component Header -->
          <div class="bg-gray-50 px-6 py-4 border-b border-gray-200">
            <div class="flex items-center justify-between">
              <div>
                <h4 class="text-lg font-semibold text-gray-900">{{ section.componentName }}.astro</h4>
                <div class="flex items-center mt-1">
                  <span 
                    class="text-xs px-2 py-1 rounded-full font-medium"
                    :class="getTypeClasses(section.componentType || section.type)"
                  >
                    {{ section.componentType || section.type }}
                  </span>
                  <span class="text-sm text-gray-500 ml-3">
                    {{ section.texts?.length || 0 }} text{{ (section.texts?.length || 0) !== 1 ? 's' : '' }} 
                    • {{ section.imageCount || 0 }} image{{ (section.imageCount || 0) !== 1 ? 's' : '' }}
                  </span>
                </div>
              </div>
              <button 
                @click="copyComponent(section)"
                class="bg-orange-500 hover:bg-orange-600 text-white py-2 px-3 rounded transition-colors text-sm font-medium"
              >
                Copy
              </button>
            </div>
          </div>

          <!-- Component Content -->
          <div class="p-6">
            <!-- Extracted Content Preview -->
            <div v-if="section.texts?.length" class="mb-4">
              <p class="text-sm font-medium text-gray-700 mb-2">Extracted Text:</p>
              <div class="flex flex-wrap gap-2">
                <span 
                  v-for="(text, index) in section.texts.slice(0, 5)" 
                  :key="index" 
                  class="inline-block bg-blue-50 text-blue-800 px-3 py-1 rounded-full text-xs font-medium"
                >
                  {{ text.length > 30 ? text.substring(0, 30) + '...' : text }}
                </span>
                <span v-if="section.texts.length > 5" class="text-xs text-gray-500 px-2 py-1">
                  +{{ section.texts.length - 5 }} more
                </span>
              </div>
            </div>

            <!-- Component Code Preview -->
            <div>
              <p class="text-sm font-medium text-gray-700 mb-2">Generated Code:</p>
              <div class="bg-gray-900 text-gray-100 rounded-lg p-4 text-sm max-h-64 overflow-auto">
                <pre><code>{{ section.code }}</code></pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, onUnmounted } from "vue"
import { updateCredits } from "@/lib/appwrite"

const props = defineProps({ userID: String })

// Reactive state
const loading = ref(false)
const error = ref(null)
const successMessage = ref("")
const generateData = ref(null)
const progress = ref(0)
const figmaURL = ref("")
const urlError = ref("")
const currentStep = ref("")
const progressMessage = ref("")
const canRetry = ref(false)

// Countdown state
const countdown = ref(60)
const showCountdown = ref(false)
let countdownInterval = null

// Progress steps
const steps = [
  { message: "Validating Figma URL...", progress: 5 },
  { message: "Updating user credits...", progress: 15 },
  { message: "Fetching Figma file data...", progress: 35 },
  { message: "Processing design frames...", progress: 55 },
  { message: "Generating Astro components...", progress: 75 },
  { message: "Finalizing generation...", progress: 95 },
  { message: "Complete!", progress: 100 }
]

// Computed properties
const isValidURL = computed(() => {
  if (!figmaURL.value) return false
  return /figma\.com\/(?:file|design)\/[a-zA-Z0-9]+/.test(figmaURL.value)
})

// Methods
const validateURL = () => {
  urlError.value = ""
  if (figmaURL.value && !isValidURL.value) {
    urlError.value = "Please enter a valid Figma file URL (e.g., https://www.figma.com/file/...)"
  }
}

const updateProgress = (step, additionalMessage = "") => {
  currentStep.value = step.message
  progress.value = step.progress
  progressMessage.value = additionalMessage || step.message
}

const sendFigma = async () => {
  if (!figmaURL.value.trim() || !isValidURL.value) {
    error.value = "Please enter a valid Figma URL"
    return
  }

  // Reset state
  loading.value = true
  error.value = null
  successMessage.value = ""
  generateData.value = null
  progress.value = 0
  canRetry.value = false

  try {
    // Step 1: Validate user
    if (!props.userID) {
      throw new Error("User not authenticated. Please log in and try again.")
    }
    
    updateProgress(steps[0])
    await sleep(300)

    // Step 2: Update credits
    updateProgress(steps[1])
    await updateCredits(props.userID)
    await sleep(500)

    // Step 3: Convert Figma URL
    updateProgress(steps[2], "Connecting to Figma API...")
    const convertFormData = new FormData()
    convertFormData.append('figmaURL', figmaURL.value)

    const convertRes = await fetch("/api/convert", {
      method: "POST",
      body: convertFormData
    })

    if (!convertRes.ok) {
      const errorData = await convertRes.json().catch(() => ({}))
      throw new Error(errorData.message || `Failed to process Figma file (${convertRes.status})`)
    }

    const convertData = await convertRes.json()
    if (!convertData.success) {
      throw new Error(convertData.message || "Failed to process Figma file")
    }

    updateProgress(steps[3], `Found ${convertData.totalFrames} frames, processing ${convertData.processedFrames?.length || 0}...`)
    await sleep(800)

    // Step 4: Generate components
    updateProgress(steps[4], "Creating Astro components from design...")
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
        metadata: convertData.metadata,
        timestamp: convertData.timestamp,
        success: true
      })
    })

    if (!generateRes.ok) {
      const errorData = await generateRes.json().catch(() => ({}))
      throw new Error(errorData.message || `Failed to generate components (${generateRes.status})`)
    }

    const generateResult = await generateRes.json()
    if (!generateResult.success) {
      throw new Error(generateResult.message || "Failed to generate components")
    }

    // Step 5: Finalize
    updateProgress(steps[5])
    await sleep(300)

    updateProgress(steps[6])
    generateData.value = generateResult
    successMessage.value = `Successfully generated ${generateResult.totalComponents} components!`
    
    // Start countdown
    startCountdown()
    
  } catch (err) {
    console.error("Conversion error:", err)
    error.value = err.message || "An unexpected error occurred"
    canRetry.value = true
    startCountdown()
  } finally {
    loading.value = false
  }
}

const retryOperation = () => {
  error.value = null
  canRetry.value = false
  sendFigma()
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

// Countdown functions
const startCountdown = () => {
  showCountdown.value = true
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

const stopCountdown = () => {
  showCountdown.value = false
  clearInterval(countdownInterval)
}

const redirectNow = () => {
  clearInterval(countdownInterval)
  showCountdown.value = false
  
  // Clear data and reset form
  generateData.value = null
  error.value = null
  successMessage.value = ""
  figmaURL.value = ""
  progress.value = 0
}

// Helper functions
const getColorForType = (type) => {
  const colors = {
    Navbar: "blue",
    Hero: "purple", 
    Banner: "purple",
    Footer: "gray",
    AboutUs: "green",
    Newsletter: "yellow",
    Blog: "indigo",
    Article: "indigo",
    Testimonial: "pink",
    Gallery: "cyan",
    CTA: "orange",
    Card: "slate",
    Button: "red",
    Feature: "emerald",
    Section: "stone"
  }
  return colors[type] || "gray"
}

const getTypeClasses = (type) => {
  const color = getColorForType(type)
  return `bg-${color}-100 text-${color}-800 border border-${color}-200`
}

const getUniqueComponentTypes = () => {
  if (!generateData.value?.sections) return 0
  return new Set(generateData.value.sections.map(s => s.componentType || s.type)).size
}

const copyToClipboard = async (text, itemName = "content") => {
  try {
    await navigator.clipboard.writeText(text)
    successMessage.value = `${itemName} copied to clipboard!`
    setTimeout(() => successMessage.value = "", 3000)
  } catch (err) {
    console.error("Copy failed:", err)
    
    // Fallback for older browsers
    try {
      const textArea = document.createElement('textarea')
      textArea.value = text
      textArea.style.position = 'fixed'
      textArea.style.opacity = '0'
      document.body.appendChild(textArea)
      textArea.select()
      document.execCommand('copy')
      document.body.removeChild(textArea)
      successMessage.value = `${itemName} copied to clipboard!`
      setTimeout(() => successMessage.value = "", 3000)
    } catch (fallbackErr) {
      error.value = "Failed to copy to clipboard. Please select and copy manually."
      setTimeout(() => error.value = null, 5000)
    }
  }
}

const copyComponent = async (section) => {
  await copyToClipboard(section.code, `${section.componentName}.astro`)
}

const downloadAllComponents = () => {
  if (!generateData.value?.sections?.length) return
  
  try {
    // Create a ZIP-like structure using multiple downloads
    const sections = generateData.value.sections
    
    // Download index.astro first
    if (generateData.value.indexFile) {
      downloadFile('index.astro', generateData.value.indexFile)
    }
    
    // Download each component with a delay
    sections.forEach((section, index) => {
      setTimeout(() => {
        downloadFile(`${section.componentName}.astro`, section.code)
      }, index * 200) // Stagger downloads
    })
    
    successMessage.value = `Downloading ${sections.length + 1} files...`
    setTimeout(() => successMessage.value = "", 5000)
    
  } catch (err) {
    error.value = "Failed to download files. Please copy components manually."
    setTimeout(() => error.value = null, 5000)
  }
}

const downloadFile = (filename, content) => {
  const blob = new Blob([content], { type: 'text/plain' })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  
  link.href = url
  link.download = filename
  link.style.display = 'none'
  
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  
  window.URL.revokeObjectURL(url)
}

// Cleanup on component unmount
onUnmounted(() => {
  if (countdownInterval) {
    clearInterval(countdownInterval)
  }
})
</script>

<style scoped>
/* Custom scrollbar for code blocks */
pre::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

pre::-webkit-scrollbar-track {
  background: rgba(0, 0, 0, 0.1);
  border-radius: 3px;
}

pre::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.3);
  border-radius: 3px;
}

pre::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 0, 0, 0.5);
}

/* Smooth transitions */
.transition-all {
  transition-property: all;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
}

/* Loading animation */
@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: .5;
  }
}

.animate-pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
</style>