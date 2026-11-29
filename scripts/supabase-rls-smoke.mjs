import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !publishableKey) {
  console.error("Supabase URL and publishable key must be configured in .env.local.");
  process.exit(1);
}

const createIsolatedClient = () =>
  createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

const userAClient = createIsolatedClient();
const userBClient = createIsolatedClient();
const runId = `airwise-rls-${randomUUID()}`;
const actionAId = `${runId}-user-a`;
const actionBId = `${runId}-user-b`;
const forgedActionId = `${runId}-forged`;
const today = new Date().toISOString().slice(0, 10);
const tests = [];

let userAId;
let userBId;
let sessionA;
let userAPreferenceCreated = false;
let userBPreferenceCreated = false;
let userBForgedPreferenceCreated = false;
let userAActionCreated = false;
let userBActionCreated = false;
let userAForgedActionCreated = false;
let userBImpactId;
let userAImpactId;
let userBForgedImpactId;

const report = (name, passed, detail) => {
  tests.push({ name, status: passed ? "PASS" : "FAIL", detail });
};

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function signInAnonymouslyWithRetry(client) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const result = await client.auth.signInAnonymously();
    if (!result.error) return result;
    if (result.error.status !== 429 || attempt === 3) return result;
    await wait(attempt * 1500);
  }
  throw new Error("Anonymous sign-in retry loop exited unexpectedly.");
}

const errorSummary = (error) =>
  JSON.stringify({
    code: error?.code ?? null,
    status: error?.status ?? null,
    message: error?.message ?? "Unknown error",
  });

const resultDetail = (result) =>
  result.error ? errorSummary(result.error) : "No database error";

async function checkCrossUserTable(client, table, column, value, ownInsert) {
  const ownerFilter = { user_id: userAId };
  if (column) ownerFilter[column] = value;

  const read = await client
    .from(table)
    .select("user_id")
    .match(ownerFilter);
  report(
    `User B cannot read User A ${table}`,
    !read.error && read.data?.length === 0,
    read.error ? errorSummary(read.error) : `rows=${read.data?.length}`,
  );

  const update = await client
    .from(table)
    .update(
      table === "user_preferences"
        ? { routine: "indoors" }
        : table === "completed_actions"
          ? { is_completed: false }
          : { mode: "bus" },
      { count: "exact" },
    )
    .match(ownerFilter)
    .select("user_id");
  report(
    `User B cannot update User A ${table}`,
    !update.error && update.count === 0 && update.data?.length === 0,
    update.error ? errorSummary(update.error) : `affected=${update.count}`,
  );

  const remove = await client
    .from(table)
    .delete({ count: "exact" })
    .match(ownerFilter)
    .select("user_id");
  report(
    `User B cannot delete User A ${table}`,
    !remove.error && remove.count === 0 && remove.data?.length === 0,
    remove.error ? errorSummary(remove.error) : `affected=${remove.count}`,
  );

  const insert = await client.from(table).insert(ownInsert);
  const code = insert.error?.code;
  report(
    `User B cannot insert into ${table} as User A`,
    code === "42501",
    resultDetail(insert),
  );
  return insert;
}

async function run() {
  const authA = await signInAnonymouslyWithRetry(userAClient);
  if (!authA.error) {
    await wait(10_000);
  }
  const authB = await signInAnonymouslyWithRetry(userBClient);
  if (authA.error || authB.error) {
    report(
      "Separate anonymous sign-ins",
      false,
      JSON.stringify({
        userA: authA.error ? errorSummary(authA.error) : "signed in",
        userB: authB.error ? errorSummary(authB.error) : "signed in",
      }),
    );
    return;
  }

  userAId = authA.data.user?.id;
  userBId = authB.data.user?.id;
  sessionA = authA.data.session;
  report(
    "Separate anonymous sign-ins",
    Boolean(
      userAId &&
        userBId &&
        userAId !== userBId &&
        authA.data.user?.is_anonymous &&
        authB.data.user?.is_anonymous,
    ),
    `distinctAnonymousUsers=${Boolean(userAId && userBId && userAId !== userBId)}`,
  );
  if (!userAId || !userBId) return;

  const preferenceA = await userAClient
    .from("user_preferences")
    .upsert({
      user_id: userAId,
      sensitivity: "sensitive",
      routine: "exercise",
    })
    .select("user_id,sensitivity,routine")
    .single();
  userAPreferenceCreated = !preferenceA.error;
  report(
    "User A saves and reads preferences",
    !preferenceA.error &&
      preferenceA.data?.user_id === userAId &&
      preferenceA.data?.routine === "exercise",
    resultDetail(preferenceA),
  );

  const invalidPreference = await userAClient
    .from("user_preferences")
    .upsert({
      user_id: userAId,
      sensitivity: "invalid",
      routine: "exercise",
    });
  report(
    "Invalid preference rejected",
    Boolean(invalidPreference.error),
    resultDetail(invalidPreference),
  );

  const preferenceB = await userBClient
    .from("user_preferences")
    .upsert({
      user_id: userBId,
      sensitivity: "general",
      routine: "commute",
    })
    .select("user_id")
    .single();
  userBPreferenceCreated = !preferenceB.error;
  report(
    "User B saves own preferences",
    !preferenceB.error && preferenceB.data?.user_id === userBId,
    resultDetail(preferenceB),
  );

  const actionA = await userAClient
    .from("completed_actions")
    .upsert(
      {
        user_id: userAId,
        action_id: actionAId,
        completed_on: today,
        is_completed: true,
      },
      { onConflict: "user_id,action_id,completed_on" },
    )
    .select("user_id,action_id,is_completed")
    .single();
  userAActionCreated = !actionA.error;
  report(
    "User A saves and reads a completed action",
    !actionA.error &&
      actionA.data?.user_id === userAId &&
      actionA.data?.is_completed === true,
    resultDetail(actionA),
  );

  const actionB = await userBClient
    .from("completed_actions")
    .insert({
      user_id: userBId,
      action_id: actionBId,
      completed_on: today,
      is_completed: true,
    })
    .select("user_id,action_id")
    .single();
  userBActionCreated = !actionB.error;
  report(
    "User B saves own completed action",
    !actionB.error && actionB.data?.user_id === userBId,
    resultDetail(actionB),
  );

  const forgedPreference = await checkCrossUserTable(
    userBClient,
    "user_preferences",
    null,
    null,
    {
      user_id: userAId,
      sensitivity: "general",
      routine: "commute",
    },
  );
  userBForgedPreferenceCreated = !forgedPreference.error;
  const forgedAction = await checkCrossUserTable(
    userBClient,
    "completed_actions",
    "action_id",
    actionAId,
    {
      user_id: userAId,
      action_id: forgedActionId,
      completed_on: today,
      is_completed: true,
    },
  );
  userAForgedActionCreated = !forgedAction.error;

  const impactA = await userAClient
    .from("impact_records")
    .insert({
      user_id: userAId,
      trip_date: today,
      distance_km: 4.25,
      mode: "metro",
      co2e_kg: 0.1488,
    })
    .select("id,user_id,distance_km,mode")
    .single();
  userAImpactId = impactA.data?.id;
  report(
    "User A saves and reads an impact record",
    !impactA.error &&
      impactA.data?.user_id === userAId &&
      Number(impactA.data?.distance_km) === 4.25,
    resultDetail(impactA),
  );

  const impactB = await userBClient
    .from("impact_records")
    .insert({
      user_id: userBId,
      trip_date: today,
      distance_km: 3,
      mode: "bus",
      co2e_kg: 0.315,
    })
    .select("id,user_id")
    .single();
  userBImpactId = impactB.data?.id;
  report(
    "User B saves own impact record",
    !impactB.error && impactB.data?.user_id === userBId,
    resultDetail(impactB),
  );

  const negativeImpact = await userAClient
    .from("impact_records")
    .insert({
      user_id: userAId,
      trip_date: today,
      distance_km: -1,
      mode: "car",
      co2e_kg: -1,
    });
  report(
    "Negative impact record rejected",
    Boolean(negativeImpact.error),
    resultDetail(negativeImpact),
  );

  const forgedImpact = await userBClient
    .from("impact_records")
    .insert({
      user_id: userAId,
      trip_date: today,
      distance_km: 2,
      mode: "bus",
      co2e_kg: 0.21,
    })
    .select("id")
    .maybeSingle();
  userBForgedImpactId = forgedImpact.data?.id;
  report(
    "User B cannot insert impact record as User A",
    forgedImpact.error?.code === "42501",
    resultDetail(forgedImpact),
  );

  await checkCrossUserTable(userBClient, "impact_records", "id", userAImpactId, {
    user_id: userAId,
    trip_date: today,
    distance_km: 1,
    mode: "bus",
    co2e_kg: 0.105,
  });

  const ownPreferencesA = await userAClient
    .from("user_preferences")
    .select("user_id")
    .eq("user_id", userAId);
  const ownPreferencesB = await userBClient
    .from("user_preferences")
    .select("user_id")
    .eq("user_id", userBId);
  const ownActionsA = await userAClient
    .from("completed_actions")
    .select("action_id")
    .eq("user_id", userAId)
    .eq("action_id", actionAId);
  const ownActionsB = await userBClient
    .from("completed_actions")
    .select("action_id")
    .eq("user_id", userBId)
    .eq("action_id", actionBId);
  const ownImpactsA = await userAClient
    .from("impact_records")
    .select("id")
    .eq("user_id", userAId)
    .eq("id", userAImpactId);
  const ownImpactsB = await userBClient
    .from("impact_records")
    .select("id")
    .eq("user_id", userBId)
    .eq("id", userBImpactId);
  const ownRowsPresent = [
    ownPreferencesA,
    ownPreferencesB,
    ownActionsA,
    ownActionsB,
    ownImpactsA,
    ownImpactsB,
  ].every((result) => !result.error && result.data?.length === 1);
  report("Each user reads only their own rows", ownRowsPresent, "checked all three tables for both sessions");

  const refreshedClient = createIsolatedClient();
  const restoreSession = await refreshedClient.auth.setSession({
    access_token: sessionA.access_token,
    refresh_token: sessionA.refresh_token,
  });
  if (restoreSession.error) {
    report("Cloud records survive session reload", false, errorSummary(restoreSession.error));
  } else {
    const refreshedRows = await Promise.all([
      refreshedClient
        .from("user_preferences")
        .select("sensitivity,routine")
        .eq("user_id", userAId)
        .maybeSingle(),
      refreshedClient
        .from("completed_actions")
        .select("action_id")
        .eq("user_id", userAId)
        .eq("action_id", actionAId),
      refreshedClient
        .from("impact_records")
        .select("id")
        .eq("user_id", userAId)
        .eq("id", userAImpactId),
    ]);
    const allRecordsSurvived = refreshedRows.every(
      (result) => !result.error && result.data,
    );
    report(
      "Cloud records survive session reload",
      allRecordsSurvived,
      allRecordsSurvived
        ? "preferences, completed action, and impact row loaded in a new authenticated client"
        : JSON.stringify(
            refreshedRows
              .filter((result) => result.error)
              .map((result) => errorSummary(result.error)),
          ),
    );
  }
  await refreshedClient.auth.signOut();
}

async function cleanup() {
  if (!userAId || !userBId) return;

  const operations = [];
  if (userAImpactId) {
    operations.push(
      userAClient
        .from("impact_records")
        .delete()
        .eq("id", userAImpactId)
        .eq("user_id", userAId),
    );
  }
  if (userBImpactId) {
    operations.push(
      userBClient
        .from("impact_records")
        .delete()
        .eq("id", userBImpactId)
        .eq("user_id", userBId),
    );
  }
  if (userBForgedImpactId) {
    operations.push(
      userAClient
        .from("impact_records")
        .delete()
        .eq("id", userBForgedImpactId)
        .eq("user_id", userAId),
    );
  }
  if (userAActionCreated) {
    operations.push(
      userAClient
        .from("completed_actions")
        .delete()
        .eq("user_id", userAId)
        .in("action_id", [actionAId, forgedActionId]),
    );
  }
  if (userAForgedActionCreated) {
    operations.push(
      userAClient
        .from("completed_actions")
        .delete()
        .eq("user_id", userAId)
        .eq("action_id", forgedActionId),
    );
  }
  if (userBActionCreated) {
    operations.push(
      userBClient
        .from("completed_actions")
        .delete()
        .eq("user_id", userBId)
        .eq("action_id", actionBId),
    );
  }
  if (userAPreferenceCreated) {
    operations.push(
      userAClient
        .from("user_preferences")
        .delete()
        .eq("user_id", userAId),
    );
  }
  if (userBForgedPreferenceCreated) {
    operations.push(
      userAClient
        .from("user_preferences")
        .delete()
        .eq("user_id", userAId),
    );
  }
  if (userBPreferenceCreated) {
    operations.push(
      userBClient
        .from("user_preferences")
        .delete()
        .eq("user_id", userBId),
    );
  }

  const results = await Promise.all(operations);
  const errors = results.filter((result) => result.error).map((result) => result.error);
  report(
    "Disposable test-row cleanup",
    errors.length === 0,
    errors.length
      ? JSON.stringify(errors.map(errorSummary))
      : `removed ${results.length} rows matching this run's generated IDs`,
  );
}

async function main() {
  try {
    await run();
  } catch (error) {
    report(
      "Integration test execution",
      false,
      error instanceof Error ? error.message : "Unexpected integration test error",
    );
  } finally {
    await cleanup();
    await Promise.all([userAClient.auth.signOut(), userBClient.auth.signOut()]);
    console.log(
      JSON.stringify(
        {
          tests,
          anonymousUsersCreated: Boolean(userAId && userBId),
          credentialsOrTokensPrinted: false,
        },
        null,
        2,
      ),
    );
    if (tests.some((test) => test.status === "FAIL")) process.exitCode = 1;
  }
}

main();
