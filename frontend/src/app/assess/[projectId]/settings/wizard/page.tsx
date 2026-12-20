"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { apiService } from "@/lib/api";
import { showToast } from "@/lib/toast";
import { useWizardStore } from "@/store/wizardStore";
import ProjectSettingsTabs from "@/components/features/projects/ProjectSettingsTabs";
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { WizardSection1 } from "@/components/features/wizard/sections/WizardSection1";
import { WizardSection2 } from "@/components/features/wizard/sections/WizardSection2";
import { WizardSection3 } from "@/components/features/wizard/sections/WizardSection3";
import { WizardSection4 } from "@/components/features/wizard/sections/WizardSection4";
import { WizardSection5 } from "@/components/features/wizard/sections/WizardSection5";
import { WizardSection6 } from "@/components/features/wizard/sections/WizardSection6";
import { IconLoader2, IconSettings, IconShieldCheck, IconAlertTriangle, IconRefresh, IconArrowLeft, IconTrash } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { Breadcrumb } from "@/components/shared/Breadcrumb";
import { isPremiumStatus } from "@/lib/constants";
import SubscriptionModal from "@/components/features/subscriptions/SubscriptionModal";

export default function ProjectWizardSettingsPage() {
  const { projectId } = useParams() as { projectId: string };
  const { isAuthenticated, loading: authLoading, user } = useAuth();
  const router = useRouter();
  const [project, setProject] = useState<any>(null);

  const {
    answers,
    engineOutput,
    loading,
    saving,
    loadSavedAnswers,
    resetStore,
  } = useWizardStore();

  const [activeSection, setActiveSection] = useState<number>(1);
  const [savingSettings, setSavingSettings] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setProject(null);
    if (isAuthenticated) {
      loadSavedAnswers(projectId);
      apiService
        .getProject(projectId)
        .then((proj) => {
          if (isMounted) setProject(proj);
        })
        .catch(() => {});
    }
    return () => {
      isMounted = false;
      resetStore();
    };
  }, [projectId, isAuthenticated, loadSavedAnswers, resetStore]);

  const premiumStatus = user?.subscription_status ? isPremiumStatus(user.subscription_status) : false;
  const projectBreadcrumbHref = premiumStatus
    ? `/assess/${projectId}/crc/dashboard`
    : `/assess/${projectId}`;

  const handleSaveAndReRun = async () => {
    if (!premiumStatus) {
      setShowSubscriptionModal(true);
      showToast.error("Upgrading to Bloom is required to re-run the compliance rules engine.");
      return;
    }

    // Perform simple validations
    if (!answers.name || answers.name.trim() === "") {
      showToast.error("System or Program Name is required.");
      return;
    }
    if (!answers.use_case) {
      showToast.error("Primary Use Case is required.");
      return;
    }
    if (!answers.regulatory_role) {
      showToast.error("Regulatory Role is required.");
      return;
    }

    setSavingSettings(true);
    try {
      const previous = (await apiService.getWizardAnswers(projectId)).answers as unknown as Record<string, unknown> | null;

      // 1. Save answers & re-run rules engine
      const res = await apiService.editWizardAnswers(projectId, answers);
      if (!res || !res.success) {
        throw new Error((res as any)?.error || "Failed to update wizard answers");
      }

      // Keep the replaced answers so the dashboard can offer its 48-hour undo
      if (previous?.wizard_status === "completed") {
        const previousAnswers = Object.fromEntries(
          Object.keys(answers).map((key) => [key, previous[key] ?? (key === "public_url" ? "" : undefined)])
        );
        localStorage.setItem(
          `wizard_rollback_snapshot_${projectId}`,
          JSON.stringify({ kind: "rerun", timestamp: Date.now(), answers: previousAnswers })
        );
      }
      
      const risks = Array.isArray(res?.outputs?.suggested_risks) ? res.outputs.suggested_risks : [];
      const components = Array.isArray(res?.outputs?.suggested_components) ? res.outputs.suggested_components : [];

      // 2. Commit/apply the changes to the project
      const applyRes = await apiService.applyWizardProfile(projectId, {
        acceptedRisks: risks.map((r: any) => r.title),
        acceptedComponents: components.map((c: any) => c.component_name),
      });
      if (!applyRes?.success) {
        throw new Error((applyRes as any)?.error || "Failed to apply wizard outputs");
      }

      showToast.success("AI Profile updated and rules engine outputs applied successfully!");
      
      // Reload the saved answers and engine output
      await loadSavedAnswers(projectId);
    } catch (err: any) {
      console.error(err);
      showToast.error(err.message || "Failed to update profile settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  if (authLoading || (loading && !engineOutput)) {
    return (
      <div className="flex flex-col justify-center items-center py-20 space-y-4">
        <IconLoader2 className="w-10 h-10 animate-spin text-primary" />
        <p className="text-muted-foreground animate-pulse text-sm font-medium">Loading compliance profile...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="text-center py-20 bg-muted/30 rounded-xl border border-dashed border-border/60 max-w-2xl mx-auto mt-10">
        <h2 className="text-2xl font-bold mb-3">Access Restricted</h2>
        <p className="text-muted-foreground mb-8">Please sign in to manage these settings.</p>
      </div>
    );
  }

  const sectionsList = [
    { id: 1, name: "Project Setup" },
    { id: 2, name: "Regulatory Role" },
    { id: 3, name: "Data and Scope" },
    { id: 4, name: "Architecture" },
    { id: 5, name: "Existing Compliance" },
    { id: 6, name: "Sensitive Domain Flags" },
  ];

  const getRiskColor = (tier: string) => {
    switch (tier) {
      case "UNACCEPTABLE": return "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30";
      case "HIGH": return "bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30";
      case "LIMITED": return "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30";
      case "MINIMAL": return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30";
      default: return "bg-slate-500/15 text-slate-700 dark:text-slate-400 border-slate-500/30";
    }
  };

  return (
    <div className="flex-1 flex flex-col w-full">
      {/* Header */}
      <div className="bg-sidebar border-b border-sidebar-border px-8 py-3 flex-none sticky top-0 z-20 shadow-xs w-full mb-8">
        <div className="w-full flex flex-col gap-2">
          {/* Top: Breadcrumb */}
          <div className="flex items-center justify-between text-xs">
            <Breadcrumb
              projectName={project?.name || answers?.name || "Loading..."}
              projectHref={projectBreadcrumbHref}
              items={[{ label: "Project Settings" }]}
            />
          </div>

          {/* Bottom: Main row */}
          <div className="flex items-center justify-between gap-4 mt-1">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => router.back()}
                type="button"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-border/60 hover:bg-muted text-xs text-foreground/80 hover:text-foreground transition-all shadow-2xs shrink-0 cursor-pointer"
              >
                <IconArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <div className="h-5 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                <IconSettings className="w-4 h-4 text-primary shrink-0" style={{ color: "var(--section-settings)" }} />
                <h1 className="text-sm font-bold text-foreground truncate">
                  Project Settings
                </h1>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="px-8 w-full pb-12 space-y-6">
        <ProjectSettingsTabs projectId={projectId} />

      {/* Summary Banner */}
      {engineOutput && (
        <Card className="border border-blue-500/25 bg-blue-500/10 dark:bg-blue-500/5 relative overflow-hidden my-6 shadow-xs">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 relative z-10">
              <span className="text-[10px] font-bold text-primary uppercase tracking-wider">Active Classification</span>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-lg text-foreground">EU Risk Tier:</h3>
                <Badge className={`font-extrabold text-xs border ${getRiskColor(engineOutput.eu_risk_tier)}`}>
                  {engineOutput.eu_risk_tier}
                </Badge>
                <Badge className={`font-extrabold text-xs border ${getRiskColor(engineOutput.internal_risk_tier === "CRITICAL" ? "UNACCEPTABLE" : engineOutput.internal_risk_tier)}`}>
                  INTERNAL: {engineOutput.internal_risk_tier}
                </Badge>
              </div>
              <p className="text-xs text-foreground/80 dark:text-muted-foreground max-w-2xl mt-1 leading-normal font-medium">
                {engineOutput.eu_risk_reason}
              </p>
            </div>
            <div className="flex-shrink-0 relative z-10">
              <span className="text-xs text-muted-foreground font-medium block sm:text-right">Frameworks in scope</span>
              <span className="text-xs font-bold text-foreground block sm:text-right mt-0.5">
                {(engineOutput.applicable_frameworks || []).join(", ") || "None"}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Settings Editor */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start mt-8">
        {/* Left Sidebar Sections List */}
        <div className="md:col-span-1 space-y-1">
          {sectionsList.map((sec) => (
            <button
              key={sec.id}
              onClick={() => setActiveSection(sec.id)}
              className={`w-full text-left px-4 py-2.5 rounded-lg text-xs font-bold transition-all border ${
                activeSection === sec.id
                  ? "bg-primary/10 text-primary border-primary/20"
                  : "bg-transparent hover:bg-muted text-muted-foreground border-transparent"
              }`}
            >
              {sec.id}. {sec.name}
            </button>
          ))}
        </div>

        {/* Right Form Editor Panel */}
        <div className="md:col-span-3 space-y-4">
          {!premiumStatus && (
            <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-foreground">AI System Profile Rules Engine is a Bloom Feature</h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Re-running the multi-framework rules engine and automatic risk mappings requires an active Bloom subscription.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => setShowSubscriptionModal(true)}
                className="text-xs font-semibold shrink-0"
              >
                Upgrade to Bloom
              </Button>
            </div>
          )}
          <Card className="border border-border/50">
            <CardHeader className="border-b border-border/40 pb-4">
              <CardTitle className="text-base font-bold">
                {sectionsList[activeSection - 1].name}
              </CardTitle>
              <CardDescription className="text-xs">
                Configure parameters for this profile section
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6 min-h-[300px]">
              {activeSection === 1 && <WizardSection1 />}
              {activeSection === 2 && <WizardSection2 />}
              {activeSection === 3 && <WizardSection3 />}
              {activeSection === 4 && <WizardSection4 />}
              {activeSection === 5 && <WizardSection5 />}
              {activeSection === 6 && <WizardSection6 />}
            </CardContent>
            <CardFooter className="border-t border-border/40 py-4 justify-end">
              <Button
                onClick={handleSaveAndReRun}
                disabled={savingSettings}
                className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs flex items-center gap-1.5"
              >
                {savingSettings ? (
                  <>
                    <IconLoader2 className="h-4 w-4 animate-spin" />
                    Updating...
                  </>
                ) : (
                  <>
                    <IconRefresh className="h-4 w-4" />
                    Save & Re-Run Rules Engine
                  </>
                )}
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>

      {/* Danger Zone — Reset AI Profile */}
      <Card className="border border-red-500/30 bg-red-500/5 dark:bg-red-500/5 mt-8">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold text-red-600 dark:text-red-400 flex items-center gap-2">
            <IconAlertTriangle className="w-4 h-4" />
            Danger Zone
          </CardTitle>
          <CardDescription className="text-xs text-red-800/70 dark:text-red-300/70">
            Destructive actions that cannot be undone.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-red-500/20 bg-red-500/5">
            <div>
              <h4 className="text-sm font-bold text-foreground">Reset AI System Profile</h4>
              <p className="text-xs text-muted-foreground mt-0.5 max-w-lg">
                Permanently delete all wizard answers and engine outputs for this project.
                The CRC dashboard will be re-gated and you will need to reconfigure the AI profile from scratch.
                Existing manually-created risks, components, and assessment responses will not be affected.
              </p>
            </div>
            {!showResetConfirm ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowResetConfirm(true)}
                className="border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300 font-bold text-xs shrink-0"
              >
                <IconTrash className="h-3.5 w-3.5 mr-1.5" />
                Reset AI Profile
              </Button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowResetConfirm(false)}
                  disabled={resetting}
                  className="text-xs font-semibold"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={resetting}
                  onClick={async () => {
                    setResetting(true);
                    try {
                      const res = await apiService.resetWizard(projectId);
                      if (res?.success) {
                        showToast.success("AI Profile reset successfully. Redirecting to dashboard...");
                        router.push(`/assess/${projectId}/crc/dashboard`);
                      } else {
                        showToast.error(res?.error || "Failed to reset AI profile.");
                      }
                    } catch (err: any) {
                      showToast.error(err?.message || "Failed to reset AI profile.");
                    } finally {
                      setResetting(false);
                      setShowResetConfirm(false);
                    }
                  }}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs"
                >
                  {resetting ? (
                    <>
                      <IconLoader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                      Resetting...
                    </>
                  ) : (
                    "Yes, Reset Everything"
                  )}
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <SubscriptionModal
        isOpen={showSubscriptionModal}
        onClose={() => setShowSubscriptionModal(false)}
        currentPlan={user?.subscription_status || "free"}
        title="Upgrade to Bloom"
        description="Upgrade to Bloom to re-run the compliance rules engine and customize your AI system profile."
      />
    </div>
    </div>
  );
}
