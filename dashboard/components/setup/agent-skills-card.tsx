import { Button } from "@/components/ui/button";
import { RecordCard } from "@/components/patterns/record-page";
import { CopyButton } from "@/components/patterns/copy-button";

const INSTALL = "npx skills add https://twominutebilling.com";
const PROMPT = "Use the two-minute-billing skill to add billing to this project, in test mode.";
const GUIDE =
  "https://twominutebilling.com/help/developers/getting-started/sdks#set-up-with-a-coding-agent";

function Command({ label, value, what }: { label: string; value: string; what: string }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-start gap-2 rounded-md bg-muted px-3 py-2">
        <code className="min-w-0 flex-1 font-mono text-xs leading-relaxed wrap-break-word">
          {value}
        </code>
        <CopyButton value={value} what={what} className="shrink-0" />
      </div>
    </div>
  );
}

/**
 * The two-minute-billing Agent Skills: a coding agent sets up billing in the operator's own
 * product (catalog as code, checkout and portal, webhooks, usage), in test mode only.
 */
export function AgentSkillsCard() {
  return (
    <RecordCard title="Set up billing in your product with a coding agent">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Our Agent Skills guide a coding agent, such as Claude Code, Codex or Cursor, through the
          setup in your own code: your catalog, checkout and portal pages, webhooks and usage
          reporting. The skills work in test mode only and leave going live to you.
        </p>
        <Command label="1. Run this in your project's terminal" value={INSTALL} what="Command" />
        <Command label="2. Then ask your agent" value={PROMPT} what="Prompt" />
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <a href={GUIDE} target="_blank" rel="noreferrer">
              Read the setup guide
            </a>
          </Button>
        </div>
      </div>
    </RecordCard>
  );
}
