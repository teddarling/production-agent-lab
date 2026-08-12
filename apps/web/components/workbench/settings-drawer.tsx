"use client";

import { Button } from "@repo/ai/components/button";
import { Drawer } from "@repo/ai/components/drawer";
import { Label } from "@repo/ai/components/label";
import { SecretInput } from "@repo/ai/components/secret-input";

import {
  CREDENTIAL_FIELDS,
  configuredCount,
  emptyCredentials,
  setCredential,
} from "@/lib/credentials";
import type { CredentialsState } from "@/lib/credentials";
import { workbenchContent } from "@/lib/workbench-content";

const { settings } = workbenchContent;

export interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  credentials: CredentialsState;
  onCredentialsChange: (next: CredentialsState) => void;
}

/**
 * BYOK key entry. Owns no key state: the values live in `Workbench` React
 * state and are never persisted anywhere.
 */
export function SettingsDrawer({
  open,
  onClose,
  credentials,
  onCredentialsChange,
}: SettingsDrawerProps) {
  const hasKeys = configuredCount(credentials) > 0;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={settings.title}
      description={settings.description}
      closeLabel={settings.closeLabel}
      footer={
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasKeys}
            onClick={() => onCredentialsChange(emptyCredentials)}
          >
            {settings.clearAllButton}
          </Button>
          <Button type="button" size="sm" onClick={onClose}>
            {settings.doneButton}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {CREDENTIAL_FIELDS.map((field) => (
          <div key={field.provider} className="space-y-1.5">
            <Label htmlFor={field.inputId} className="text-xs font-medium">
              {field.label}
            </Label>
            <SecretInput
              id={field.inputId}
              value={credentials[field.provider]}
              placeholder={field.placeholder}
              revealLabel={field.revealLabel}
              concealLabel={field.concealLabel}
              onChange={(event) =>
                onCredentialsChange(
                  setCredential(credentials, field.provider, event.target.value),
                )
              }
            />
          </div>
        ))}
      </div>

      <p
        role="note"
        className="mt-6 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground"
      >
        {settings.persistenceNotice}
      </p>
    </Drawer>
  );
}
