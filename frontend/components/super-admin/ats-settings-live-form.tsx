"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { FieldError } from "@/components/ui/field-error";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { useAsyncData } from "@/hooks/use-async-data";
import {
  getATSConfiguration,
  updateATSConfiguration,
} from "@/services/ats.service";
import type {
  ATSConfiguration,
} from "@/types/admin-workflows";

const formSchema = z
  .object({
    technicalSkillsWeight: z.number().int().min(0).max(100),
    relevantExperienceWeight: z.number().int().min(0).max(100),
    requiredTechnologiesWeight: z.number().int().min(0).max(100),
    responsibilitiesWeight: z.number().int().min(0).max(100),
    educationWeight: z.number().int().min(0).max(100),
    otherRequirementsWeight: z.number().int().min(0).max(100),
    strongMatchMin: z.number().int().min(0).max(100),
    goodMatchMin: z.number().int().min(0).max(100),
    moderateMatchMin: z.number().int().min(0).max(100),
  })
  .superRefine((values, context) => {
    const total =
      values.technicalSkillsWeight +
      values.relevantExperienceWeight +
      values.requiredTechnologiesWeight +
      values.responsibilitiesWeight +
      values.educationWeight +
      values.otherRequirementsWeight;
    if (total !== 100) {
      context.addIssue({
        code: "custom",
        path: ["technicalSkillsWeight"],
        message: "All six weights must total exactly 100%.",
      });
    }
    if (
      values.moderateMatchMin >= values.goodMatchMin ||
      values.goodMatchMin >= values.strongMatchMin
    ) {
      context.addIssue({
        code: "custom",
        path: ["moderateMatchMin"],
        message: "Score thresholds must satisfy moderate < good < strong.",
      });
    }
  });

type SettingsFormValues = z.infer<typeof formSchema>;

const weightFields = [
  { name: "technicalSkillsWeight", label: "Technical Skills", color: "bg-blue-600" },
  { name: "relevantExperienceWeight", label: "Relevant Experience", color: "bg-indigo-500" },
  { name: "requiredTechnologiesWeight", label: "Required Technologies", color: "bg-sky-500" },
  { name: "responsibilitiesWeight", label: "Responsibilities / Project Experience", color: "bg-emerald-500" },
  { name: "educationWeight", label: "Education / Certifications", color: "bg-violet-500" },
  { name: "otherRequirementsWeight", label: "Other JD Requirements", color: "bg-amber-500" },
] as const;

const inputClassName =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function toFormValues(configuration: ATSConfiguration): SettingsFormValues {
  return {
    technicalSkillsWeight: configuration.weights.technicalSkills,
    relevantExperienceWeight: configuration.weights.relevantExperience,
    requiredTechnologiesWeight: configuration.weights.requiredTechnologies,
    responsibilitiesWeight: configuration.weights.responsibilities,
    educationWeight: configuration.weights.educationCertifications,
    otherRequirementsWeight: configuration.weights.otherRequirements,
    strongMatchMin: configuration.scoreBands.strongMatchMin,
    goodMatchMin: configuration.scoreBands.goodMatchMin,
    moderateMatchMin: configuration.scoreBands.moderateMatchMin,
  };
}

function toConfiguration(values: SettingsFormValues): ATSConfiguration {
  return {
    weights: {
      technicalSkills: values.technicalSkillsWeight,
      relevantExperience: values.relevantExperienceWeight,
      requiredTechnologies: values.requiredTechnologiesWeight,
      responsibilities: values.responsibilitiesWeight,
      educationCertifications: values.educationWeight,
      otherRequirements: values.otherRequirementsWeight,
    },
    scoreBands: {
      strongMatchMin: values.strongMatchMin,
      goodMatchMin: values.goodMatchMin,
      moderateMatchMin: values.moderateMatchMin,
    },
  };
}

export function AtsSettingsLiveForm() {
  const { toast } = useToast();
  const fetcher = useCallback(() => getATSConfiguration(), []);
  const { data, isLoading, error, refetch, setData } = useAsyncData(fetcher);
  const savedValues = data ? toFormValues(data) : null;
  const [saveError, setSaveError] = useState("");
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(formSchema),
    mode: "onBlur",
    values: savedValues ?? undefined,
  });

  const watchedValues = useWatch({ control });
  const liveTotal = weightFields.reduce(
    (sum, field) => sum + (Number(watchedValues[field.name]) || 0),
    0,
  );

  async function save(values: SettingsFormValues) {
    setSaveError("");
    try {
      const saved = await updateATSConfiguration(toConfiguration(values));
      const savedForm = toFormValues(saved);
      setData(saved);
      reset(savedForm);
      toast("ATS scoring configuration saved.", "success");
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Unable to save ATS configuration.";
      setSaveError(message);
      toast(message, "error");
    }
  }

  if (isLoading) return <LoadingSpinner label="Loading ATS configuration..." />;
  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        <p>{error ?? "ATS configuration is unavailable."}</p>
        <button
          className="mt-2 font-semibold underline"
          onClick={() => void refetch()}
          type="button"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="ats-form-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h2 className="text-lg font-semibold text-slate-950" id="ats-form-heading">
            Match scoring configuration
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Saved values are loaded from and persisted to the ATS configuration API.
          </p>
        </div>
        <StatusBadge
          label={`Current input total: ${liveTotal}%`}
          tone={liveTotal === 100 ? "success" : "warning"}
        />
      </div>

      <form className="mt-6 space-y-6" onSubmit={handleSubmit(save)}>
        <div className="grid gap-4 sm:grid-cols-2">
          {weightFields.map((field) => (
            <label
              className="block text-sm font-medium text-slate-700"
              key={field.name}
            >
              {field.label} (%)
              <input
                {...register(field.name, { valueAsNumber: true })}
                aria-invalid={Boolean(errors[field.name])}
                className={inputClassName}
                max={100}
                min={0}
                step={1}
                type="number"
              />
              <FieldError
                id={`${field.name}-error`}
                message={errors[field.name]?.message}
              />
            </label>
          ))}
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Match score thresholds
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {(
              [
                ["strongMatchMin", "Strong Match minimum"],
                ["goodMatchMin", "Good Match minimum"],
                ["moderateMatchMin", "Moderate Match minimum"],
              ] as const
            ).map(([name, label]) => (
              <label
                className="block text-sm font-medium text-slate-700"
                key={name}
              >
                {label} (%)
                <input
                  {...register(name, { valueAsNumber: true })}
                  aria-invalid={Boolean(errors[name])}
                  className={inputClassName}
                  max={100}
                  min={0}
                  step={1}
                  type="number"
                />
                <FieldError
                  id={`${name}-error`}
                  message={errors[name]?.message}
                />
              </label>
            ))}
          </div>
          <FieldError
            id="score-bands-error"
            message={errors.moderateMatchMin?.message}
          />
        </div>

        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          Minimum review score and parser-failure fallback are not part of the
          current backend configuration contract; they cannot be saved here.
        </p>
        {saveError && (
          <p className="text-sm text-rose-700" role="alert">
            {saveError}
          </p>
        )}
        <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
          <p className="text-xs leading-5 text-slate-500">
            All six weights must total 100%. The backend validates threshold
            ordering before saving.
          </p>
          <button
            className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Saving..." : "Save scoring settings"}
          </button>
        </div>
      </form>

      {savedValues && (
        <div className="mt-7 border-t border-slate-100 pt-6">
          <h3 className="font-semibold text-slate-900">Saved configuration</h3>
          <ul className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {weightFields.map((field) => {
              const percentage = savedValues[field.name];
              return (
                <li key={field.name}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-700">{field.label}</span>
                    <span className="tabular-nums text-slate-500">
                      {percentage}%
                    </span>
                  </div>
                  <div
                    aria-label={`${field.label}: ${percentage}%`}
                    aria-valuemax={100}
                    aria-valuemin={0}
                    aria-valuenow={percentage}
                    className="h-2 overflow-hidden rounded-full bg-slate-100"
                    role="progressbar"
                  >
                    <div
                      className={`h-full ${field.color}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-5 text-sm text-slate-600">
            Strong ≥ {savedValues.strongMatchMin}% · Good ≥{" "}
            {savedValues.goodMatchMin}% · Moderate ≥{" "}
            {savedValues.moderateMatchMin}%
          </p>
        </div>
      )}
    </section>
  );
}
