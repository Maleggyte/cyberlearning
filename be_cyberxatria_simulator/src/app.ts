import express, { type ErrorRequestHandler } from "express";
import apiRoutes from "./routes";

const app = express();

app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
    }
    next();
});

app.use(express.json({ limit: "512kb" }));

const handleJsonError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error.type === "entity.parse.failed") {
        res.status(400).json({ success: false, errors: ["Isi request bukan JSON yang valid."] });
    } else if (error.type === "entity.too.large") {
        res.status(413).json({ success: false, errors: ["Ukuran request melebihi 512 KB."] });
    } else {
        next(error);
    }
};
app.use(handleJsonError);

app.get("/", (_req, res) => {
    res.json({
        success: true,
        message: "Windows OS Simulator API is running",
    });
});

app.use("/api", apiRoutes);

export default app;
