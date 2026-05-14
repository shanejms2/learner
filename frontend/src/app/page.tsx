import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

export default function Home() {
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 px-6 py-12">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Spaced repetition</Badge>
          <Badge variant="outline">OpenRouter</Badge>
          <Badge variant="outline">Next.js + shadcn</Badge>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Learner
        </h1>
        <p className="text-muted-foreground text-pretty">
          Adaptive flashcards and follow-up questions for concepts, vocabulary,
          and memorization — powered by FastAPI, PostgreSQL, and your choice of
          models via OpenRouter.
        </p>
      </header>

      <Separator />

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-medium text-foreground">Learning modes</h2>
        <Tabs defaultValue="concept" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="concept">Concept</TabsTrigger>
            <TabsTrigger value="vocabulary">Vocabulary</TabsTrigger>
            <TabsTrigger value="cloze">Cloze</TabsTrigger>
          </TabsList>
          <TabsContent value="concept">
            <Card>
              <CardHeader>
                <CardTitle>Concept cards</CardTitle>
                <CardDescription>
                  Questions and explanations with deeper follow-ups.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
                <p>Example: “What is the difference between TCP and UDP?”</p>
                <Button type="button" variant="outline" size="sm" disabled>
                  Generate (wire API next)
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="vocabulary">
            <Card>
              <CardHeader>
                <CardTitle>Vocabulary cards</CardTitle>
                <CardDescription>
                  Context sentence on the front; meaning, etymology, and hooks on
                  the back.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                <p>Example: laconic — “lack of words” hook from Laconia.</p>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="cloze">
            <Card>
              <CardHeader>
                <CardTitle>Cloze memorization</CardTitle>
                <CardDescription>
                  Blanked phrases for quotes, formulas, dates, and lists.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                <p>
                  Example: “The mitochondria is the ___ of the cell.” →
                  powerhouse.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
