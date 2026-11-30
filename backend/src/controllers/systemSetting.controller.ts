
import type { Request, Response, NextFunction } from "express";
import {
  getSystemSettings,
  updateSystemSettings,
} from "../services/systemSetting.service";

export const getSystemSettingsController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const settings = await getSystemSettings();

    res.status(200).json({
      success: true,
      settings,
    });
  } catch (error) {
    next(error);
  }
};

export const updateSystemSettingsController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const settings = await updateSystemSettings(req.body);

    res.status(200).json({
      success: true,
      message: "System settings updated successfully",
      settings,
    });
  } catch (error) {
    next(error);
  }
};
