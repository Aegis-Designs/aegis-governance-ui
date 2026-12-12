<script>
import { COPY } from '../utils/copy';
import { fileUrl } from '../utils/ledger';
import { chaseNote, claudePrompt, gateCommands, lizQuestion } from '../utils/remedy';
import { askLiz, copyText, dropLizContext } from '../utils/actions';

/**
 * The "Fix this" brief for one Ledger row (level 1 remediation). It shows the
 * open item, the risk, the files, the gates that prove the fix and what done
 * looks like, and offers three actions that copy text or open Liz. Nothing on it
 * writes to the cluster or the repo.
 */
export default {
  name: 'AegisFixBrief',

  props: {
    /** buildBrief() output. */
    brief:   { type: Object, required: true },
    /** GitHub web URL of the lab repo, or null for no links. */
    repoUrl: { type: String, default: null },
  },

  emits: ['close'],

  data() {
    return {
      copy: COPY, status: '', fallback: '', contextId: null, busy: false
    };
  },

  computed: {
    kind() {
      return this.brief.kind;
    },
    title() {
      return COPY.fix.title(this.brief.id);
    },
  },

  mounted() {
    this.$refs.first?.focus?.();
  },

  beforeUnmount() {
    dropLizContext(this.$store, this.contextId);
  },

  methods: {
    link(path) {
      return this.repoUrl && this.brief.commit ? fileUrl(this.repoUrl, this.brief.commit, path) : null;
    },
    async put(text, what) {
      const ok = await copyText(text);

      this.fallback = ok ? '' : text;
      this.status = ok ? COPY.fix.copied(what) : COPY.fix.copyFailed;
    },
    copyClaude() {
      return this.put(claudePrompt(this.brief), COPY.fix.claudeWhat);
    },
    copyNote() {
      return this.put(chaseNote(this.brief), COPY.fix.noteWhat);
    },
    copyGates() {
      return this.put(gateCommands(this.brief), COPY.fix.gatesWhat);
    },
    async liz() {
      if (this.busy) {
        return;
      }
      this.busy = true;
      dropLizContext(this.$store, this.contextId);
      try {
        const r = await askLiz(this.$store, this.brief);

        this.contextId = r.contextId;
        this.fallback = r.opened || r.copied ? '' : lizQuestion(this.brief);
        this.status = r.opened ? COPY.fix.lizOpened : r.copied ? COPY.fix.lizCopied : COPY.fix.copyFailed;
      } finally {
        this.busy = false;
      }
    },
    onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.$emit('close');
      }
    },
  },
};
</script>

<template>
  <div
    class="aegis-fix-scrim"
    @click.self="$emit('close')"
  >
    <section
      class="aegis-fix"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      :data-testid="`aegis-fix-${ brief.id }`"
      :data-kind="kind"
      @keydown="onKey"
    >
      <header class="aegis-fix-head">
        <h2 class="m-0">
          {{ title }}
          <span
            v-if="kind !== 'pr'"
            class="aegis-fix-kind"
            :class="`aegis-fix-kind-${ kind }`"
          >{{ kind === 'escalate' ? copy.fix.needsChase : copy.fix.checklist }}</span>
        </h2>
        <button
          ref="first"
          type="button"
          class="btn btn-sm role-secondary"
          @click="$emit('close')"
        >
          {{ copy.fix.close }}
        </button>
      </header>

      <div class="aegis-fix-body">
        <dl class="aegis-fix-dl">
          <dt>{{ copy.fix.risk }}</dt>
          <dd>
            <strong>{{ brief.risk }}</strong>
            <span
              v-if="brief.id2025"
              class="text-muted"
            > · 2025: {{ brief.id2025 }}</span>
          </dd>
          <dt>{{ copy.fix.gap }}</dt>
          <dd data-testid="aegis-fix-item">
            {{ brief.item }}
          </dd>
          <dt v-if="kind !== 'checklist'">
            {{ copy.fix.done }}
          </dt>
          <dd
            v-if="kind !== 'checklist'"
            data-testid="aegis-fix-done"
          >
            {{ brief.doneWhen }}
          </dd>
        </dl>

        <div
          v-if="kind === 'escalate'"
          class="aegis-fix-callout aegis-fix-escalate"
          data-testid="aegis-fix-escalate"
        >
          <p class="m-0">
            {{ copy.fix.escalateWhy }}
          </p>
          <ul>
            <li
              v-for="r in brief.guard.reasons"
              :key="r.key"
            >
              {{ copy.fix.escalation[r.key] }}<span
                v-if="r.detected"
                class="text-muted"
              > {{ copy.fix.detected }}</span>
            </li>
          </ul>
        </div>

        <div
          v-if="kind === 'checklist'"
          class="aegis-fix-callout"
          data-testid="aegis-fix-checklist"
        >
          <p class="m-0">
            {{ copy.fix.checklistWhy }}
          </p>
          <ol>
            <li
              v-for="(c, i) in brief.checklist"
              :key="i"
            >
              {{ c }}
            </li>
          </ol>
        </div>

        <h3>{{ copy.fix.files }}</h3>
        <ul
          v-if="brief.files.length"
          class="aegis-fix-files"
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
          class="text-muted"
        >
          {{ copy.drawer.noFiles }}
        </p>

        <h3>{{ brief.rowGates ? copy.fix.rowGates : copy.fix.gates }}</h3>
        <p
          v-if="!brief.gates.length"
          class="text-muted"
        >
          {{ copy.fix.noGate }}
        </p>
        <div
          v-for="g in brief.gates"
          :key="g.id"
          class="aegis-fix-gate"
        >
          <div><strong class="aegis-mono">{{ g.id }}</strong> {{ g.title }}</div>
          <pre class="aegis-fix-cmd">{{ g.command }}</pre>
          <div class="aegis-fix-pass">
            <span class="text-muted">{{ copy.fix.passWhen }}</span> {{ g.passWhen }}
          </div>
        </div>
        <p
          v-if="brief.unknownGates.length"
          class="text-muted"
        >
          {{ copy.fix.unknownGates(brief.unknownGates.join(', ')) }}
        </p>
      </div>

      <footer class="aegis-fix-foot">
        <div class="aegis-fix-actions">
          <button
            v-if="kind === 'pr'"
            type="button"
            class="btn role-primary"
            data-testid="aegis-copy-claude"
            @click="copyClaude"
          >
            {{ copy.fix.copyClaude }}
          </button>
          <button
            v-if="kind === 'escalate'"
            type="button"
            class="btn role-primary"
            data-testid="aegis-copy-note"
            @click="copyNote"
          >
            {{ copy.fix.copyNote }}
          </button>
          <button
            type="button"
            class="btn role-secondary"
            data-testid="aegis-ask-liz"
            :disabled="busy"
            @click="liz"
          >
            {{ copy.fix.askLiz }}
          </button>
          <button
            type="button"
            class="btn role-secondary"
            data-testid="aegis-copy-gates"
            @click="copyGates"
          >
            {{ copy.fix.copyGates }}
          </button>
        </div>
        <p
          class="aegis-fix-status"
          role="status"
          aria-live="polite"
          data-testid="aegis-fix-status"
        >
          {{ status }}
        </p>
        <textarea
          v-if="fallback"
          class="aegis-fix-fallback"
          readonly
          rows="6"
          :value="fallback"
        />
        <p class="aegis-fix-note">
          {{ copy.fix.readOnly }}
        </p>
      </footer>
    </section>
  </div>
</template>

<style lang="scss" scoped>
.aegis-fix-scrim {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.45);
}

.aegis-fix {
  display: flex;
  flex-direction: column;
  width: min(760px, 100%);
  max-height: calc(100vh - 48px);
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--body-bg);
  color: var(--body-text);
  box-shadow: 0 8px 32px var(--shadow, rgba(0, 0, 0, 0.3));
  font-size: 14px;

  h3 { margin: 18px 0 6px; font-size: 15px; }
}

.aegis-fix-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--border);

  h2 { font-size: 20px; }
}

.aegis-fix-kind {
  margin-left: 10px;
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
  vertical-align: 3px;
}

.aegis-fix-kind-escalate { border-color: var(--warning); background: var(--warning-banner-bg, transparent); }

.aegis-fix-body {
  flex: 1;
  overflow-y: auto;
  padding: 4px 20px 12px;
}

.aegis-fix-dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 8px 18px;
  margin: 12px 0 0;

  dt { color: var(--muted); }
  dd { margin: 0; overflow-wrap: anywhere; }
}

.aegis-fix-callout {
  margin-top: 14px;
  padding: 10px 14px;
  border-left: 3px solid var(--info);
  background: var(--box-bg, transparent);

  ul, ol { margin: 6px 0 0; padding-left: 20px; }
  li + li { margin-top: 4px; }
}

.aegis-fix-escalate { border-left-color: var(--warning); }

.aegis-fix-files {
  margin: 0;
  padding-left: 18px;
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 13px;

  li { padding: 2px 0; }
}

.aegis-mono { font-family: 'Roboto Mono', Menlo, Consolas, monospace; }

.aegis-fix-gate {
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
}

.aegis-fix-cmd {
  max-height: 120px;
  margin: 6px 0;
  overflow: auto;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--box-bg, transparent);
  font-size: 13px;
  white-space: pre-wrap;
  word-break: break-word;
}

.aegis-fix-pass { font-size: 13px; }

.aegis-fix-foot {
  padding: 12px 20px 16px;
  border-top: 1px solid var(--border);
}

.aegis-fix-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.aegis-fix-status {
  min-height: 20px;
  margin: 8px 0 0;
}

.aegis-fix-fallback {
  width: 100%;
  margin-top: 6px;
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 13px;
}

.aegis-fix-note {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
