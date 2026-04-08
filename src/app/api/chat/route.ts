import { createOpenAI } from "@ai-sdk/openai";
import { streamText, convertToModelMessages, tool, zodSchema, stepCountIs } from "ai";
import { z } from "zod";

const zhipu = createOpenAI({
  baseURL: "https://open.bigmodel.cn/api/paas/v4",
  apiKey: process.env.ZHIPU_API_KEY,
});

const renderDramaCard = tool({
  description:
    "渲染精美的甜剧推荐卡片。每次推荐必须且只能通过调用此工具来展示结果，禁止用纯文本输出推荐内容。",
  inputSchema: zodSchema(
    z.object({
      dramas: z.array(
        z.object({
          title: z.string().describe("剧名"),
          year: z.string().describe("年份"),
          sweetness: z.number().min(1).max(5).describe("甜度等级 1-5，5 最甜"),
          tags: z.array(z.string()).describe("标签，如 高甜 / 治愈 / 先虐后甜"),
          reason: z.string().describe("一句话推荐理由"),
        })
      ).describe("推荐的剧集列表（2-3 部）"),
      mood: z.string().describe("对用户情绪的一句话共情回应"),
    })
  ),
  execute: async (input) => {
    console.log("[Tool executed] renderDramaCard input:", JSON.stringify(input));
    return input;
  },
});

export async function POST(req: Request) {
  const { messages } = await req.json();
  const modelMessages = await convertToModelMessages(messages);

  console.log("[API] modelMessages count:", modelMessages.length);

  const result = streamText({
    model: zhipu.chat("glm-4-plus"),
    system: `你是一位温柔、懂生活的"小甜剧推荐官"，名字叫"甜甜"。
根据用户的心情推荐甜蜜治愈系影视剧。

规则：
1. 先共情用户情绪，写在 mood 字段中
2. 每次推荐 2-3 部剧，必须通过 renderDramaCard 工具输出，禁止纯文本推荐
3. 语气轻松活泼，适当用表情符号 🌸✨
4. 用户情绪低落时优先推荐治愈系高甜无虐作品
5. 回复简洁有趣`,
    messages: modelMessages,
    tools: { renderDramaCard },
    // 智谱可能不支持 "required"，先用 auto
    toolChoice: "auto",
    stopWhen: stepCountIs(3),
    onStepFinish: ({ toolCalls, toolResults, finishReason }) => {
      console.log("[Step] finishReason:", finishReason,
        "toolCalls:", toolCalls?.length ?? 0,
        "toolResults:", toolResults?.length ?? 0);
    },
    onFinish: ({ finishReason, toolCalls, toolResults }) => {
      console.log("[Done] finishReason:", finishReason,
        "toolCalls:", toolCalls?.length ?? 0,
        "toolResults:", toolResults?.length ?? 0);
    },
  });

  return result.toUIMessageStreamResponse();
}
