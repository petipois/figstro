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
          {{ busy ? "Converting…" : !figmaToken ? "Connect Figma first" : "Convert" }}
        </button>
      </div>
      <p v-if="showUrlError" class="mt-2 text-sm text-red-600">
        That doesn't look like a Figma file link. Copy it from Figma's Share dialog.
      </p>
      <p v-else class="mt-2 text-sm text-gray-500">
        Copy the link from the file's Share menu or address bar.
      </p>

      <fieldset class="mt-5 border-t border-line pt-5">
        <legend class="sr-only">Output style</legend>
        <p class="mb-2 text-sm font-semibold text-ink">Output</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <label
            v-for="opt in outputOptions"
            :key="opt.value"
            class="flex cursor-pointer gap-3 rounded-md border p-3 transition-colors"
            :class="outputMode === opt.value ? 'border-brand bg-brand/5' : 'border-line hover:border-line-strong'"
          >
            <input v-model="outputMode" type="radio" name="output-mode" :value="opt.value" :disabled="busy" class="mt-0.5 border-line-strong text-brand focus:ring-brand" />
            <span>
              <span class="block text-sm font-semibold text-ink">{{ opt.label }}</span>
              <span class="block text-xs leading-relaxed text-gray-500">{{ opt.hint }}</span>
            </span>
          </label>
        </div>
      </fieldset>
    </form>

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
    </div>

    <!-- Results -->
    <div v-if="result" class="space-y-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="eyebrow mb-1">Result</p>
          <h2 class="text-2xl font-black tracking-tight text-ink">{{ result.fileName }}</h2>
          <p class="mt-1 text-sm text-gray-600">
            {{ result.components.length }} component{{ result.components.length === 1 ? "" : "s" }} from
            {{ result.totalFrames }} frame{{ result.totalFrames === 1 ? "" : "s" }} · {{ result.mode === "templates" ? "section templates" : "auto layout" }}<span v-if="result.skippedFrames > 0"> · {{ result.skippedFrames }} empty frame{{ result.skippedFrames === 1 ? "" : "s" }} skipped</span>
          </p>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-outline" @click="reset">New conversion</button>
          <button class="btn btn-dark" :disabled="zipping" @click="downloadZip">{{ zipping ? "Packing…" : "Download .zip" }}</button>
        </div>
      </div>

      <div v-if="summary" class="panel space-y-1.5 p-4 text-sm text-gray-600">
        <p v-if="summary.assets"><span class="font-semibold text-ink">Assets:</span> {{ summary.assets }}. The zip puts files in <code class="font-mono text-xs">public/images/</code>.</p>
        <p v-if="summary.fonts"><span class="font-semibold text-ink">Fonts:</span> {{ summary.fonts }}</p>
        <p><span class="font-semibold text-ink">Screens:</span> matches your design from 768px up and adapts below it.</p>
        <p v-for="n in summary.notes" :key="n" class="text-amber-700">{{ n }}</p>
        <p v-if="zipWarning" class="text-amber-700">{{ zipWarning }}</p>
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
              <button v-if="!activeFile?.asset" class="btn btn-sm btn-primary" @click="copy(activeFile)">{{ copied === activeFile?.path ? "Copied ✓" : "Copy" }}</button>
            </div>
          </div>
          <div v-if="activeFile?.asset" class="flex max-h-[520px] min-h-60 items-center justify-center bg-[repeating-conic-gradient(#f1f1ee_0_25%,#fff_0_50%)] bg-[length:20px_20px] p-6">
            <img :src="activeFile.url" :alt="activeFile.label" class="max-h-[460px] max-w-full object-contain" />
          </div>
          <pre v-else class="max-h-[520px] overflow-auto bg-ink p-5 font-mono text-xs leading-relaxed text-gray-100"><code>{{ activeFile?.content }}</code></pre>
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
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { makeZip } from "@/lib/zip";

const STORAGE_KEY = "figstro:last-result";
const TOKEN_KEY = "figstro:figma-token";
const MODE_KEY = "figstro:output-mode";
const outputOptions = [
  { value: "layout", label: "Match my auto layout", hint: "Mirrors your layers: flex, gaps, padding and Fill/Hug/Fixed sizing, with exact values." },
  { value: "templates", label: "Section templates", hint: "Clean components with props (Hero, Navbar…). Your copy, a generic layout." },
];
const FIGMA_RE = /figma\.com\/(?:file|design|proto)\/[a-zA-Z0-9]+/;
const steps = ["Opening your Figma file", "Reading frames", "Exporting images and icons", "Writing Astro components"];

const figmaURL = ref("");
const busy = ref(false);
const step = ref(0);
const error = ref("");
const result = ref(null);
const activePath = ref("");
const copied = ref("");
const zipping = ref(false);
const zipWarning = ref("");
let stepTimer = null;

// The user's Figma token lives only in this browser.
const figmaToken = ref("");
const outputMode = ref("layout");
watch(outputMode, (m) => {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {}
});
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
const canSubmit = computed(() => !!figmaToken.value && isValidURL.value);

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
    ...(result.value.assets ?? []).map((a) => ({
      path: a.path,
      label: a.path.replace(/^public\//, ""),
      type: a.kind === "svg" ? "SVG" : "Image",
      asset: true,
      url: a.url,
    })),
  ];
});

const summary = computed(() => {
  const r = result.value;
  if (!r || r.mode === "templates") return null;
  const images = (r.assets ?? []).filter((a) => a.kind === "image").length;
  const svgFiles = (r.assets ?? []).filter((a) => a.kind === "svg").length;
  const parts = [];
  if (images) parts.push(`${images} image${images === 1 ? "" : "s"}`);
  if (r.inlinedSvgs) parts.push(`${r.inlinedSvgs} icon${r.inlinedSvgs === 1 ? "" : "s"} inlined as SVG`);
  if (svgFiles) parts.push(`${svgFiles} SVG file${svgFiles === 1 ? "" : "s"}`);
  const google = (r.fonts ?? []).filter((f) => f.google).map((f) => f.family);
  const other = (r.fonts ?? []).filter((f) => !f.google).map((f) => f.family);
  const fonts = [];
  if (google.length) fonts.push(`${google.join(", ")} ${google.length === 1 ? "loads" : "load"} from Google Fonts in index.astro.`);
  if (other.length) {
    const one = other.length === 1;
    fonts.push(`${other.join(", ")} ${one ? "isn't" : "aren't"} on Google Fonts, so add ${one ? "it" : "them"} with @font-face.`);
  }
  return { assets: parts.join(" · "), fonts: fonts.join(" "), notes: r.notes ?? [] };
});
const activeFile = computed(() => files.value.find((f) => f.path === activePath.value) ?? files.value[0]);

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
      body: JSON.stringify({ figmaURL: figmaURL.value, figmaToken: figmaToken.value, mode: outputMode.value }),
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
    if (!res.ok || !data.success) throw new Error(data.message || `Request failed (${res.status})`);

    result.value = data;
    activePath.value = "src/pages/index.astro";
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

// Figma's file host may refuse cross-origin reads, so fall back to our proxy.
async function fetchAsset(url) {
  try {
    const res = await fetch(url);
    if (res.ok) return new Uint8Array(await res.arrayBuffer());
  } catch {}
  const res = await fetch(`/api/asset?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error(await res.text().catch(() => "Download failed"));
  return new Uint8Array(await res.arrayBuffer());
}

async function downloadOne(file) {
  if (!file) return;
  if (!file.asset) return save(new Blob([file.content], { type: "text/plain" }), file.label);
  try {
    save(new Blob([await fetchAsset(file.url)]), file.label.split("/").pop());
  } catch (err) {
    error.value = `Couldn't download ${file.label}: ${err.message}`;
  }
}

async function downloadZip() {
  if (zipping.value) return;
  zipping.value = true;
  zipWarning.value = "";
  const slug = (result.value?.fileName || "figstro").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "figstro";
  const entries = [];
  const failed = [];
  try {
    await Promise.all(
      files.value.map(async (f) => {
        if (!f.asset) return entries.push({ path: f.path, content: f.content });
        try {
          entries.push({ path: f.path, content: await fetchAsset(f.url) });
        } catch {
          failed.push(f.path);
        }
      })
    );
    if (failed.length) {
      entries.push({
        path: "public/images/MISSING.txt",
        content: `These files couldn't be downloaded (Figma's links expire after a while). Convert the design again, or export them from Figma:\n\n${failed.join("\n")}\n`,
      });
      zipWarning.value = `${failed.length} file${failed.length === 1 ? "" : "s"} couldn't be downloaded and ${failed.length === 1 ? "is" : "are"} listed in public/images/MISSING.txt. Converting again gives fresh links.`;
    }
    entries.sort((a, b) => a.path.localeCompare(b.path));
    save(makeZip(entries), `${slug}-astro.zip`);
  } finally {
    zipping.value = false;
  }
}

onMounted(() => {
  figmaToken.value = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || "";
  if (localStorage.getItem(MODE_KEY) === "templates") outputMode.value = "templates";
  rememberToken.value = !sessionStorage.getItem(TOKEN_KEY);

  // Keep the last result across reloads in this tab.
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
