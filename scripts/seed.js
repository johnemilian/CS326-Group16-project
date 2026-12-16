import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import * as usersRepository from "../repositories/usersRepository.js";

if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI must be set. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);
try {
  const passwordHash = await bcrypt.hash("tomatoes", 12);
  const user = await usersRepository.create({ username: "admin", role: "admin", email: undefined, passwordHash });
  if (!user) {
    console.error(`Some error occurred while creating the admin user.`);
    process.exitCode = 1;
  } else {
    console.log(`Admin user created with username 'admin' and password 'tomatoes'.`);
  }
} finally {
  await mongoose.disconnect();
}
