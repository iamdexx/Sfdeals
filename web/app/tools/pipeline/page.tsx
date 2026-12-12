import type { Metadata } from "next";
import { PipelineBoard } from "@/components/Tools.tsx";

export const metadata: Metadata = { title: "Pipeline" };
export default function Pipeline() { return <PipelineBoard />; }
