import express, { type Router } from "express";
import { createItem, getItems } from "../controllers/itemsController";

const router: Router = express.Router();

router.get("/", getItems);
router.post("/", createItem);

export default router;
