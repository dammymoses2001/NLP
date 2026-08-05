/**
 * Train and save the intent classification model.
 * Usage: npm run train
 */
import "../../app/init";
import { ensureTrained, INTENTS } from "./index";

(async () => {
  console.log("Training intents:", Object.values(INTENTS).join(", "));
  await ensureTrained({ force: true });
  console.log("Model trained and saved to model.nlp");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
