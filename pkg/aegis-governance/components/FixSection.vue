<script>
import { COPY } from '../utils/copy';
import { fileUrl } from '../utils/ledger';
import { claudePrompt, gateCommands, triageNote } from '../utils/remedy';
import { copyText } from '../utils/actions';

/**
 * "How to fix", inline in the peek: steps, what done looks like, the files,
 * and buttons that copy a prompt for Claude Code, the gate commands, or a
 * triage note. 0.3.1's Fix this brief, without the modal. Nothing here writes
 * to the cluster or the repo.
 */
export default {
  name: 'AgFixSection',

  props: {
    /** buildBrief() output. */
    brief:   { type: Object, required: true },
    /** GitHub web URL of the map's repo, or null for no links. */
    repoUrl: { type: String, default: null },
  },

  data() {
    return {
      copy: COPY, status: '', fallback: ''
    };
  },

  computed: {
    kind() {
      return this.brief.kind;
    },
    steps() {
      return this.kind === 'checklist' ? this.brief.checklist : this.kind === 'pr' ? COPY.fix.prSteps : [];
    },
  },

  methods: {
    link(path) {
      return this.repoUrl && this.brief.commit ? fileUrl(this.repoUrl, this.brief.commit, path) : null;
    },
    async put(text) {
      const ok = await copyText(text);

      this.fallback = ok ? '' : text;
      this.status = ok ? COPY.fix.copied : COPY.fix.copyFailed;
    },
    copyFix() {
      return this.put(claudePrompt(this.brief));
    },
    copyTriage() {
      return this.put(triageNote(this.brief));
    },
    copyGates() {
      return this.put(gateCommands(this.brief));
    },
  },
};
</script>

<template>
  <div
    class="ag-fix"
    :data-kind="kind"
    :data-testid="`ag-fix-${ brief.id }`"
  >
    <div
      v-if="kind === 'escalate'"
      class="ag-fix-callout"
      data-testid="ag-fix-escalate"
    >
      <p>{{ copy.fix.escalate }}</p>
      <ul>
        <li
          v-for="r in brief.guard.reasons"
          :key="r.key"
        >
          {{ copy.fix.escalation[r.key] }}<span
            v-if="r.detected"
            class="ag-meta"
          > {{ copy.fix.detected }}</span>
        </li>
      </ul>
    </div>
    <p
      v-if="kind === 'checklist'"
      class="ag-fix-note"
    >
      {{ copy.fix.checklist }}
    </p>

    <template v-if="steps.length">
      <h4>{{ copy.fix.steps }}</h4>
      <ol class="ag-fix-steps">
        <li
          v-for="(s, i) in steps"
          :key="i"
        >
          {{ s }}
        </li>
      </ol>
    </template>

    <template v-if="kind !== 'checklist'">
      <h4>{{ copy.fix.done }}</h4>
      <p
        class="ag-fix-done"
        data-testid="ag-fix-done"
      >
        {{ brief.doneWhen }}
      </p>
    </template>

    <h4>{{ copy.fix.files }}</h4>
    <ul
      v-if="brief.files.length"
      class="ag-fix-files"
    >
      <li
        v-for="f in brief.files"
        :key="f"
      >
        <a
          v-if="link(f)"
          :href="link(f)"
          target="_blank"
          rel="noopener noreferrer nofollow"
        >{{ f }}</a>
        <span v-else>{{ f }}</span>
      </li>
    </ul>
    <p
      v-else
      class="ag-meta"
    >
      {{ copy.fix.noFiles }}
    </p>

    <div class="ag-fix-actions">
      <button
        v-if="kind === 'pr'"
        type="button"
        class="ag-btn ag-btn-primary"
        data-testid="ag-copy-fix"
        @click="copyFix"
      >
        {{ copy.button.copyFix }}
      </button>
      <button
        v-if="kind === 'escalate'"
        type="button"
        class="ag-btn ag-btn-primary"
        data-testid="ag-copy-triage"
        @click="copyTriage"
      >
        {{ copy.button.copyTriage }}
      </button>
      <button
        type="button"
        class="ag-btn"
        data-testid="ag-copy-gates"
        @click="copyGates"
      >
        {{ copy.button.copyGates }}
      </button>
      <span
        class="ag-fix-status"
        role="status"
        aria-live="polite"
        data-testid="ag-fix-status"
      >{{ status }}</span>
    </div>
    <textarea
      v-if="fallback"
      class="ag-fix-fallback"
      readonly
      rows="6"
      :value="fallback"
    />
    <p class="ag-meta ag-fix-readonly">
      {{ copy.fix.readOnly }}
    </p>
  </div>
</template>

<style lang="scss" scoped>
.ag-fix {
  h4 {
    margin: 14px 0 4px;
    color: var(--ag-muted);
    font-size: 12px;
    font-weight: 600;
    line-height: 16px;
  }

  p { margin: 0; }
}

.ag-fix-callout {
  padding: 10px 12px;
  border: 1px solid var(--ag-line);
  border-left: 2px solid var(--ag-warn);
  border-radius: 6px;

  ul { margin: 6px 0 0; padding-left: 18px; }
}

.ag-fix-note { color: var(--ag-muted); }

.ag-fix-steps {
  margin: 0;
  padding-left: 18px;

  li { padding: 2px 0; }
}

.ag-fix-files {
  margin: 0;
  padding: 0;
  font-family: var(--ag-mono);
  font-size: 12px;
  line-height: 18px;
  list-style: none;

  li { overflow-wrap: anywhere; }
}

.ag-fix-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
}

.ag-fix-status {
  color: var(--ag-muted);
  font-size: 12px;
}

.ag-fix-fallback {
  width: 100%;
  margin-top: 8px;
  font-family: var(--ag-mono);
  font-size: 12px;
}

.ag-fix-readonly { margin-top: 8px !important; }
</style>
