import { defineHandler } from "nitro";
import { isOwner } from "../../../utils/admin";

export default defineHandler((event) => ({ isOwner: isOwner(event) }));
