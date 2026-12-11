import app from "./app.ts";
import { connectToMongoDB } from "./app/config/db.ts";

app.listen(5000,()=>{
    connectToMongoDB()
});
