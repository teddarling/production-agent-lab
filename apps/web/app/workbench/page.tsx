import type { Metadata } from "next";

import { Workbench } from "@/components/workbench/workbench";
import { workbenchContent } from "@/lib/workbench-content";

export const metadata = {
  title: workbenchContent.metadataTitle,
  description: workbenchContent.metadataDescription,
} satisfies Metadata;

export default function WorkbenchPage() {
  return <Workbench />;
}
