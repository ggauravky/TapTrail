import { PageFade } from "@/components/page-fade";

/** Unlike a layout, a template is new for every page. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageFade>{children}</PageFade>;
}
