
import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { updateSystemSettingSchema } from "../validators/systemSetting.validator";
import {
  getSystemSettingsController,
  updateSystemSettingsController,
} from "../controllers/systemSetting.controller";

const router = Router();

router.use(authMiddleware);
router.use(authorizeRoles("super_admin"));

router.get("/", getSystemSettingsController);

router.patch(
  "/",
  validateRequest({ body: updateSystemSettingSchema }),
  updateSystemSettingsController
);

export default router;
