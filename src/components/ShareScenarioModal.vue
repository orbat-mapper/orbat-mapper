<script setup lang="ts">
import { useClipboard } from "@vueuse/core";
import NewSimpleModal from "@/components/NewSimpleModal.vue";
import { Button } from "@/components/ui/button";
import { inject, ref } from "vue";
import { uploadSharedScenario, useShareHistory } from "@/composables/scenarioShare";
import { activeScenarioKey } from "@/components/injects";
import InputGroup from "@/components/InputGroup.vue";
import ToggleField from "@/components/ToggleField.vue";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ClipboardCopyIcon, LoaderCircleIcon, TriangleAlertIcon } from "@lucide/vue";
import { encryptScenario } from "@/utils/crypto";

const open = defineModel<boolean>({ default: false });

const activeScenario = inject(activeScenarioKey)!;
const { copy, copied } = useClipboard();
const { addToHistory } = useShareHistory();

const generatedUrl = ref("");
const error = ref("");
const isLoading = ref(false);

const usePassword = ref(false);
const password = ref("");
const description = ref("");
const showPassword = ref(false);

async function generateLink() {
  if (usePassword.value && !password.value) return;
  isLoading.value = true;
  error.value = "";
  try {
    const scenarioData = activeScenario.io.serializeToObject();
    // The scenario is always encrypted with a random link key before upload.
    // A password adds an inner layer, so the link alone is not enough.
    const payload = usePassword.value
      ? await encryptScenario(scenarioData, password.value, {
          header: { description: description.value },
        })
      : scenarioData;

    const { id, url } = await uploadSharedScenario(payload);
    generatedUrl.value = url;
    addToHistory({
      id,
      name: activeScenario.store.state.info.name || "Unnamed scenario",
      url,
      encrypted: usePassword.value,
    });
  } catch (e: any) {
    console.error(e);
    error.value = e.message || "An unexpected error occurred.";
  } finally {
    isLoading.value = false;
  }
}

function onCopy() {
  copy(generatedUrl.value);
}
</script>

<template>
  <NewSimpleModal v-model="open" dialog-title="Share scenario" class="sm:max-w-xl">
    <template #description
      >Share this scenario by copying the link below. The link will remain valid for 90
      days.
    </template>
    <div class="space-y-4">
      <div
        v-if="isLoading"
        class="text-muted-foreground flex items-center justify-center gap-2 py-8"
      >
        <LoaderCircleIcon class="animate-spin" />
        Generating Link...
      </div>

      <div v-else-if="error" class="space-y-4">
        <Alert variant="destructive">
          <TriangleAlertIcon class="size-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            {{ error }}
          </AlertDescription>
        </Alert>
        <div class="flex justify-end gap-2">
          <Button variant="secondary" @click="open = false">Close</Button>
          <Button @click="generateLink">Try Again</Button>
        </div>
      </div>

      <div v-else-if="generatedUrl" class="space-y-4">
        <div class="flex items-end gap-2">
          <InputGroup
            v-model="generatedUrl"
            label="Sharable URL"
            class="grow"
            readonly
            @click="($event.target as HTMLInputElement).select()"
          />
          <Button @click="onCopy" class="mb-0.5">
            {{ copied ? "Copied!" : "Copy Link" }}
            <ClipboardCopyIcon class="" />
          </Button>
        </div>

        <Alert>
          <TriangleAlertIcon class="size-4" />
          <AlertDescription>
            The scenario is encrypted, and the key is part of the link. Anyone with the
            full link{{ usePassword ? " and the password" : "" }} can view this scenario.
          </AlertDescription>
        </Alert>

        <div class="flex justify-end">
          <Button variant="secondary" @click="open = false">Close</Button>
        </div>
      </div>

      <div v-else class="space-y-4">
        <Alert>
          <TriangleAlertIcon class="size-4" />
          <AlertDescription>
            The scenario is encrypted in your browser before it is uploaded. The
            decryption key is only stored in the link, so the server cannot read the
            scenario. Anyone with the full link
            {{ usePassword ? "and the password" : "" }} can view it.
          </AlertDescription>
        </Alert>

        <div class="space-y-4 pt-2">
          <ToggleField v-model="usePassword">Also require a password</ToggleField>

          <div v-if="usePassword" class="space-y-4 rounded-md border p-4">
            <InputGroup
              v-model="password"
              label="Password"
              :type="showPassword ? 'text' : 'password'"
              placeholder="Enter password"
            />

            <ToggleField v-model="showPassword">Show password</ToggleField>

            <div>
              <InputGroup
                v-model="description"
                label="Description (optional)"
                placeholder="Description"
              />
              <p class="mt-1 text-xs text-yellow-600 dark:text-yellow-500">
                This description is visible to anyone with the link, without the password.
              </p>
            </div>
          </div>
        </div>
        <p>
          Click the button below to upload the scenario and generate a shareable link.
        </p>
        <div class="flex justify-end gap-2">
          <Button variant="secondary" @click="open = false">Cancel</Button>
          <Button @click="generateLink" :disabled="usePassword && !password"
            >Upload and generate link</Button
          >
        </div>
      </div>
    </div>
  </NewSimpleModal>
</template>
