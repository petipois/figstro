<template>
  <div class="w-full space-y-6 text-left">
    <!-- Figma token -->
    <div v-if="!figmaToken || editingToken" class="panel p-5 sm:p-6" :class="{ 'border-red-300': tokenError }">
      <div class="mb-4 flex items-start justify-between gap-4">
        <div>
          <p class="eyebrow mb-1">Step 1</p>
          <h2 class="text-lg font-bold text-ink">Connect your Figma account</h2>
          <p class="mt-1 text-sm text-gray-600">
            Figstro reads files with your own Figma personal access token, so it can open any file your account can see. Private files included.
          </p>
        </div>
        <button v-if="figmaToken" type="button" class="btn btn-sm text-gray-500 hover:text-ink" @click="cancelTokenEdit">Cancel</button>
      </div>

      <ol class="mb-5 space-y-1.5 rounded-md border border-dashed border-line bg-paper p-4 text-sm text-gray-600">
        <li><span class="font-mono text-brand">1.</span> In Figma, open <strong class="font-medium text-ink">Settings → Security → Personal access tokens</strong>.</li>
        <li><span class="font-mono text-brand">2.</span> Click <strong class="font-medium text-ink">Generate new token</strong> and give <strong class="font-medium text-ink">File content</strong> read-only access.</li>
        <li><span class="font-mono text-brand">3.</span> Copy the token (it starts with <code class="font-mono text-xs">figd_</code>) and paste it below.</li>
      </ol>

      <form class="flex flex-col gap-3 sm:flex-row" @submit.prevent="saveToken">
        <label for="figma-token" class="sr-only">Figma personal access token</label>
        <input
          id="figma-token"
          v-model.trim="tokenDraft"
          type="password"
          autocomplete="off"
          spellcheck="false"
          placeholder="figd_…"
          class="flex-1 rounded-md border-line-strong px-4 py-3 font-mono text-sm focus:border-brand focus:ring-brand"
        />
        <button type="submit" class="btn btn-dark sm:w-44" :disabled="!tokenDraft">Save token</button>
      </form>
      <p v-if="tokenError" class="mt-2 text-sm text-red-600">{{ tokenError }}</p>

      <div class="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <label class="inline-flex items-center gap-2 text-gray-600">
          <input v-model="rememberToken" type="checkbox" class="rounded border-line-strong text-brand focus:ring-brand" />
          Remember on this device
        </label>
        <a href="https://help.figma.com/hc/en-us/articles/8085703771159-Manage-personal-access-tokens" target="_blank" rel="noopener" class="text-gray-500 underline decoration-line-strong underline-offset-4 hover:text-ink">
          Figma's guide to tokens ↗
        </a>
      </div>
      <p class="mt-4 font-mono text-xs text-gray-400">
        Your token stays in this browser. It's sent to Figstro only while a conversion runs and is never saved on our servers.
      </p>
    </div>

    <div v-else class="panel flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
      <p class="flex items-center gap-2 text-gray-600">
        <span class="h-2 w-2 rounded-full bg-emerald-500"></span>
        Figma connected
        <span class="font-mono text-xs text-gray-400">••••{{ figmaToken.slice(-4) }}</span>
      </p>
      <div class="flex gap-1">
        <button type="button" class="btn btn-sm text-gray-500 hover:text-ink" @click="editToken">Change</button>
        <button type="button" class="btn btn-sm text-gray-500 hover:text-red-600" @click="removeToken">Remove</button>
      </div>
    </div>

    <!-- Input -->
    <form class="panel p-5 sm:p-6" :class="{ 'opacity-60': !figmaToken }" @submit.prevent="convert">
      <label for="figma-url" class="mb-2 block text-sm font-semibold text-ink">Figma file link</label>
      <div class="flex flex-col gap-3 sm:flex-row">
        <input
          id="figma-url"
          v-model.trim="figmaURL"
          type="url"
          inputmode="url"
          autocomplete="off"
          placeholder="https://www.figma.com/design/…"
          :disabled="busy"
          class="flex-1 rounded-md border-line-strong px-4 py-3 font-mono text-sm focus:border-brand focus:ring-brand disabled:bg-gray-50"
          :class="{ 'border-red-400': showUrlError }"
        />
        <button type="submit" class="btn btn-primary sm:w-44" :disabled="busy || !canSubmit">
          <svg v-if="busy" class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity=".3" stroke-width="3" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
          </svg>
          {{ busy ? "Converting…" : !figmaToken ? "Connect Figma first" : credits > 0 ? "Convert · 1 credit" : "Out of credits" }}
        </button>
      </div>
      <p v-if="showUrlError" class="mt-2 text-sm text-red-600">
        That doesn't look like a Figma file link. Copy it from Figma's Share dialog.
      </p>
      <p v-else class="mt-2 text-sm text-gray-500">
        Copy the link from the file's Share menu or address bar. You're only charged if the conversion succeeds.
      </p>
    </form>

    <!-- Out of credits -->
    <div v-if="credits <= 0 && !busy" class="panel flex flex-col gap-4 border-brand/40 bg-brand/5 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="font-semibold text-ink">You're out of credits</p>
        <p class="text-sm text-gray-600">Top up to keep converting. Credits never expire.</p>
      </div>
      <a href="/checkout" class="btn btn-primary shrink-0">Buy {{ packCredits }} credits</a>
    </div>

    <!-- Progress -->
    <div v-if="busy" class="panel p-5 sm:p-6" aria-live="polite">
      <ol class="space-y-3">
        <li v-for="(label, i) in steps" :key="label" class="flex items-center gap-3 text-sm">
          <span
            class="flex h-5 w-5 items-center justify-center rounded-full border font-mono text-[10px]"
            :class="i < step ? 'border-brand bg-brand text-white' : i === step ? 'border-brand text-brand' : 'border-line text-gray-400'"
          >
            <template v-if="i < step">✓</template><template v-else>{{ i + 1 }}</template>
          </span>
          <span :class="i <= step ? 'text-ink' : 'text-gray-400'">{{ label }}</span>
        </li>
      </ol>
    </div>

    <!-- Error -->
    <div v-if="error" class="panel border-red-200 bg-red-50 p-5" role="alert">
      <p class="font-semibold text-red-800">Conversion didn't go through</p>
      <p class="mt-1 text-sm text-red-700">{{ error }}</p>
      <p class="mt-2 font-mono text-xs text-red-600/80">No credit was used.</p>
    </div>

    <!-- Results -->
    <div v-if="result" class="space-y-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="eyebrow mb-1">Result</p>
          <h2 class="text-2xl font-black tracking-tight text-ink">{{ result.fileName }}</h2>
          <p class="mt-1 text-sm text-gray-600">
            {{ result.components.length }} component{{ result.components.length === 1 ? "" : "s" }} from
            {{ result.totalFrames }} frame{{ result.totalFrames === 1 ? "" : "s" }}<span v-if="result.skippedFrames > 0"> · {{ result.skippedFrames }} empty frame{{ result.skippedFrames === 1 ? "" : "s" }} skipped</span>
          </p>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-outline" @click="reset">New conversion</button>
          <button class="btn btn-dark" @click="downloadZip">Download .zip</button>
        </div>
      </div>

      <div class="panel grid overflow-hidden lg:grid-cols-[240px_1fr]">
        <!-- File list -->
        <nav class="border-b border-line bg-paper lg:border-r lg:border-b-0" aria-label="Generated files">
          <p class="eyebrow px-4 pt-4 pb-2">Files</p>
          <ul class="max-h-72 overflow-auto pb-2 lg:max-h-[560px]">
            <li v-for="f in files" :key="f.path">
              <button
                class="flex w-full items-center justify-between gap-2 px-4 py-2 text-left font-mono text-xs transition-colors"
                :class="f.path === activePath ? 'bg-white text-ink shadow-[inset_2px_0_0_var(--color-brand)]' : 'text-gray-600 hover:bg-white/60'"
                @click="activePath = f.path"
              >
                <span class="truncate">{{ f.label }}</span>
                <span class="shrink-0 text-[10px] text-gray-400">{{ f.type }}</span>
              </button>
            </li>
          </ul>
        </nav>

        <!-- Code viewer -->
        <div class="min-w-0">
          <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <p class="truncate font-mono text-xs text-gray-500">{{ activeFile?.path }}</p>
            <div class="flex shrink-0 gap-2">
              <button class="btn btn-sm btn-outline" @click="downloadOne(activeFile)">Download</button>
              <button class="btn btn-sm btn-primary" @click="copy(activeFile)">{{ copied === activeFile?.path ? "Copied ✓" : "Copy" }}</button>
            </div>
          </div>
          <pre class="max-h-[520px] overflow-auto bg-ink p-5 font-mono text-xs leading-relaxed text-gray-100"><code>{{ activeFile?.content }}</code></pre>
        </div>
      </div>

      <details class="panel group">
        <summary class="flex cursor-pointer list-none items-center justify-between p-5 text-sm font-semibold text-ink">
          Compare with the original Figma design
          <span class="font-mono text-gray-400 transition-transform group-open:rotate-45">+</span>
        </summary>
        <iframe
          :src="`https://www.figma.com/embed?embed_host=figstro&url=${encodeURIComponent(result.figmaURL)}`"
          class="h-[560px] w-full border-t border-line"
          title="Figma design preview"
          allowfullscreen
          loading="lazy"
        ></iframe>
      </details>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { makeZip } from "@/lib/zip";

const props = defineProps({
  initialCredits: { type: Number, default: 0 },
  packCredits: { type: Number, default: 20 },
});

const STORAGE_KEY = "figstro:last-result";
const TOKEN_KEY = "figstro:figma-token";
const FIGMA_RE = /figma\.com\/(?:file|design|proto)\/[a-zA-Z0-9]+/;
const steps = ["Opening your Figma file", "Reading frames", "Writing Astro components"];

const figmaURL = ref("");
const credits = ref(props.initialCredits);
const busy = ref(false);
const step = ref(0);
const error = ref("");
const result = ref(null);
const activePath = ref("");
const copied = ref("");
let stepTimer = null;

// The user's Figma token lives only in this browser.
const figmaToken = ref("");
const tokenDraft = ref("");
const rememberToken = ref(true);
const editingToken = ref(false);
const tokenError = ref("");

function saveToken() {
  const t = tokenDraft.value.trim();
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(t)) {
    tokenError.value = "That doesn't look like a Figma token. Copy the whole token, which starts with figd_.";
    return;
  }
  figmaToken.value = t;
  tokenDraft.value = "";
  tokenError.value = "";
  editingToken.value = false;
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  (rememberToken.value ? localStorage : sessionStorage).setItem(TOKEN_KEY, t);
}

function editToken() {
  editingToken.value = true;
  tokenDraft.value = "";
  setTimeout(() => document.getElementById("figma-token")?.focus());
}

function cancelTokenEdit() {
  editingToken.value = false;
  tokenError.value = "";
}

function removeToken() {
  figmaToken.value = "";
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

const isValidURL = computed(() => FIGMA_RE.test(figmaURL.value));
const showUrlError = computed(() => figmaURL.value.length > 10 && !isValidURL.value);
const canSubmit = computed(() => !!figmaToken.value && isValidURL.value && credits.value > 0);

const files = computed(() => {
  if (!result.value) return [];
  return [
    { path: "src/pages/index.astro", label: "index.astro", type: "Page", content: result.value.indexFile },
    ...result.value.components.map((c) => ({
      path: `src/components/${c.fileName}`,
      label: c.fileName,
      type: c.type,
      content: c.code,
    })),
  ];
});
const activeFile = computed(() => files.value.find((f) => f.path === activePath.value) ?? files.value[0]);

function setCredits(n) {
  credits.value = n;
  window.dispatchEvent(new CustomEvent("figstro:credits", { detail: n }));
}

async function convert() {
  if (!canSubmit.value || busy.value) return;
  busy.value = true;
  error.value = "";
  result.value = null;
  step.value = 0;
  stepTimer = setInterval(() => {
    if (step.value < steps.length - 1) step.value++;
  }, 1400);

  try {
    const res = await fetch("/api/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ figmaURL: figmaURL.value, figmaToken: figmaToken.value }),
    });
    const data = await res.json().catch(() => ({}));

    if (data.code === "unauthenticated") {
      window.location.href = "/login?redirect_url=/converter";
      return;
    }
    if (data.code === "figma_token") {
      tokenError.value = data.message;
      editToken();
      return;
    }
    if (data.code === "no_credits") {
      setCredits(0);
      return;
    }
    if (!res.ok || !data.success) throw new Error(data.message || `Request failed (${res.status})`);

    result.value = data;
    activePath.value = "src/pages/index.astro";
    setCredits(data.credits);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {}
  } catch (err) {
    error.value = err.message || "Unexpected error. Please try again.";
  } finally {
    clearInterval(stepTimer);
    busy.value = false;
  }
}

function reset() {
  result.value = null;
  error.value = "";
  figmaURL.value = "";
  sessionStorage.removeItem(STORAGE_KEY);
  document.getElementById("figma-url")?.focus();
}

async function copy(file) {
  if (!file) return;
  try {
    await navigator.clipboard.writeText(file.content);
    copied.value = file.path;
    setTimeout(() => copied.value === file.path && (copied.value = ""), 2000);
  } catch {
    error.value = "Couldn't access the clipboard. Select the code and copy it manually.";
  }
}

function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadOne(file) {
  if (file) save(new Blob([file.content], { type: "text/plain" }), file.label);
}

function downloadZip() {
  const slug = (result.value?.fileName || "figstro").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "figstro";
  save(makeZip(files.value.map((f) => ({ path: f.path, content: f.content }))), `${slug}-astro.zip`);
}

onMounted(() => {
  figmaToken.value = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || "";
  rememberToken.value = !sessionStorage.getItem(TOKEN_KEY);

  // Keep the last result across reloads in this tab — the user already paid for it.
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
    if (saved?.components) {
      result.value = saved;
      figmaURL.value = saved.figmaURL || "";
      activePath.value = "src/pages/index.astro";
    }
  } catch {}
});

onUnmounted(() => clearInterval(stepTimer));
</script>
