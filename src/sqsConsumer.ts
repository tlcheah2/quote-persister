import "dotenv/config";
import { Consumer } from "sqs-consumer";
import { SQSClient } from "@aws-sdk/client-sqs";
import { getQuoteCollection } from "./mongodb";

/**
 * Shape of a scraped-quote message published by the quote-extractor.
 */
interface ScrapeQuoteMessage {
  quoteText: string;
  author: string;
  category: string;
  source: string;
}

/**
 * Parses and validates the SQS message body.
 * Throws if the body is missing, invalid JSON, or lacks required fields.
 */
function parseMessage(body: string | undefined): ScrapeQuoteMessage {
  if (!body) {
    throw new Error("Message body is empty");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new Error(`Message body is not valid JSON: ${body}`);
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`Message body must be a JSON object. Got: ${body}`);
  }

  const msg = parsed as Record<string, unknown>;
  if (typeof msg.quoteText !== "string" || typeof msg.author !== "string") {
    throw new Error(
      `Message body must contain "quoteText" and "author" strings. Got: ${body}`,
    );
  }

  return {
    quoteText: msg.quoteText,
    author: msg.author,
    category: typeof msg.category === "string" ? msg.category : "",
    source: typeof msg.source === "string" ? msg.source : "",
  };
}

/**
 * Upserts a quote into MongoDB, keyed by the quote text.
 * If the quote already exists, the author/category are updated.
 */
async function persistQuote(quote: ScrapeQuoteMessage): Promise<void> {
  const collection = await getQuoteCollection();

  const filter = { quote: quote.quoteText };
  const update = {
    $set: {
      quote: quote.quoteText,
      author: quote.author,
      category: quote.category,
    },
  };
  const options = { upsert: true };

  await collection.updateOne(filter, update, options);
}

// --- SQS Consumer setup ---
const queueUrl =
  process.env.SQS_QUEUE_URL ??
  "http://localhost:4566/quotes/scraped-quote-queue"; // LocalStack default

const sqs = new SQSClient({
  region: process.env.AWS_REGION ?? "us-east-1",
  endpoint: process.env.SQS_ENDPOINT, // set for LocalStack
});

const consumer = Consumer.create({
  queueUrl,
  sqs,
  // Persisting a single quote is fast, but give some headroom for MongoDB
  // connection establishment on cold starts.
  visibilityTimeout: 60,
  heartbeatInterval: 30,
  handleMessage: async (message) => {
    const quote = parseMessage(message.Body);
    console.log(
      `📨 Received quote from ${quote.author}` +
        (quote.category ? ` (category: ${quote.category})` : ""),
    );

    await persistQuote(quote);

    console.log(`✅ Persisted quote: "${quote.quoteText.slice(0, 60)}..."`);
    return message;
  },
});

consumer.on("error", (err) => {
  console.error("❌ SQS consumer error:", err.message);
});

consumer.on("processing_error", (err, message) => {
  console.error(
    `❌ Processing error for message ${message.MessageId}:`,
    err.message,
  );
});

consumer.on("timeout_error", (err, message) => {
  console.error(
    `⏱️ Timeout processing message ${message.MessageId}:`,
    err.message,
  );
});

consumer.start();
console.log(`🚀 quote-persister started — listening on ${queueUrl}`);
