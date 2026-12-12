import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
function template(content) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#E5E7EB;font-family:Arial,Helvetica,sans-serif;color:#1F2937;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0B1F3A;">
      <tr><td align="center" style="padding:28px 16px;">
        <img src="https://apexaviationtx.com/apexwhite.png" alt="Apex Advantage" width="160" style="display:block;margin:0 auto 10px;height:auto;max-width:160px;">
        <div style="font-size:14px;font-weight:700;letter-spacing:2px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">APEX ADVANTAGE</div>
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="padding:32px 24px 8px;">
        ${content}
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="padding:20px 24px 28px;border-top:1px solid #E5E7EB;margin-top:12px;">
        <p style="font-size:12px;color:#4B5563;margin:16px 0 4px;text-align:center;font-family:Arial,Helvetica,sans-serif;">Apex Aviation &middot; Austin, TX</p>
        <p style="font-size:11px;margin:0 0 8px;text-align:center;font-family:Arial,Helvetica,sans-serif;">
          <a href="https://apexaviationtx.com" style="color:#4B5563;text-decoration:underline;">apexaviationtx.com</a>
        </p>
        <p style="font-size:11px;margin:0;text-align:center;font-family:Arial,Helvetica,sans-serif;">
          <a href="https://apexaviationtx.com/email-preferences.html" style="color:#4B5563;text-decoration:underline;">Manage email preferences</a>
        </p>
      </td></tr>
    </table>
  </div>
</body></html>`;
}
function escapeIlike(value) {
    return value.replace(/[\\%_]/g, (c) => '\\' + c);
}
function emailHeadline(text) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;font-family:Arial,Helvetica,sans-serif;">${text}</h2>`;
}
function emailParagraph(text, opts) {
    const color = opts?.muted ? '#4B5563' : '#1F2937';
    const size = opts?.muted ? '13px' : '15px';
    return `<p style="color:${color};font-size:${size};line-height:1.7;margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;">${text}</p>`;
}
function emailButton(label, href) {
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;"><tr><td style="background:#F4B400;">` +
        `<a href="${href}" style="display:inline-block;padding:14px 28px;color:#0B1F3A;text-decoration:none;font-weight:bold;font-size:15px;font-family:Arial,Helvetica,sans-serif;">${label}</a>` +
        `</td></tr></table>`;
}
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const CRON_SECRET = Deno.env.get('LIFECYCLE_CRON_SECRET');
const SITE_ORIGIN = Deno.env.get('SITE_ORIGIN') ?? 'https://apexaviationtx.com';
const LIFECYCLE_TEST_MODE_ENABLED = Deno.env.get('LIFECYCLE_TEST_MODE_ENABLED') === 'true';
const LIFECYCLE_TEST_RECIPIENT_EMAIL = Deno.env.get('LIFECYCLE_TEST_RECIPIENT_EMAIL');
const LIFECYCLE_TEST_SEND_COOLDOWN_MS = 5 * 60 * 1000;
const READINESS_THRESHOLDS = [25, 50, 75, 90];
const COUNTDOWN_DAYS = [30, 14, 7, 3, 1];
const WEAK_AREA_THROTTLE_DAYS = 14;
const INACTIVITY_THROTTLE_DAYS = 30;
const INACTIVITY_TRIGGER_DAYS = 7;
const REACTIVATION_INACTIVE_TRIGGER_DAYS = 14;
const REACTIVATION_INACTIVE_THROTTLE_DAYS = 14;
const INACTIVITY_COORDINATION_GAP_DAYS = 10;
const ENGAGEMENT_NUDGE_STALE_CEILING_DAYS = 90;
const WEEKLY_PROGRESS_THROTTLE_DAYS = 7;
const STUDY_SECONDS_TARGET = 5 * 3600;
const CHECKRIDE_TIMING_SCHEDULES = {
    within_14_days: [1, 3, 6],
    within_30_days: [1, 3, 7, 12],
    within_60_days: [1, 3, 7, 14],
    more_than_60_days: [1, 7, 21],
    not_scheduled: [1, 14, 30],
};
const DEFAULT_UPSELL_TIMING_BUCKET = 'within_60_days';
const ABANDONED_CHECKOUT_MIN_HOURS = 1;
const ABANDONED_CHECKOUT_MAX_DAYS = 7;
const ABANDONED_CHECKOUT_FOLLOWUP_HOURS = 48;
const CHECKRIDE_PREP_CHECKOUT_PURPOSES = ['unlock-checkride-prep', 'signup-and-unlock-checkride-prep'];
const ABANDONED_CHECKOUT_SUPPORTED_PURPOSES = [...CHECKRIDE_PREP_CHECKOUT_PURPOSES, 'ground-school-registration', 'book-mock-oral'];
const ABANDONED_CHECKOUT_SUPPRESSION_REASONS = {
    OPT_OUT: 'marketing_opt_out',
    ALREADY_ENTITLED: 'already_entitled',
    ALREADY_ENTITLED_AT_SEND_TIME: 'already_entitled_at_send_time',
    UNSUPPORTED_PURPOSE: 'unsupported_purpose',
    MISSING_EMAIL: 'missing_email',
};
function abandonedCheckoutCtaUrl(recoveryStage) {
    return `${PORTAL_LOGIN_URL}?dest=checkride-prep&utm_source=email&utm_medium=email&utm_campaign=abandoned_checkout&utm_content=${recoveryStage}`;
}
async function hasCheckridePrepEntitlement(supabase, profileId) {
    const { data } = await supabase.from('profiles').select('checkride_prep_unlocked').eq('id', profileId).maybeSingle();
    return !!data?.checkride_prep_unlocked;
}
function decideAbandonedCheckoutAction(attempt, profile) {
    if (!attempt.email)
        return { action: 'suppress', reason: ABANDONED_CHECKOUT_SUPPRESSION_REASONS.MISSING_EMAIL };
    if (!ABANDONED_CHECKOUT_SUPPORTED_PURPOSES.includes(attempt.purpose)) {
        return { action: 'skip', reason: ABANDONED_CHECKOUT_SUPPRESSION_REASONS.UNSUPPORTED_PURPOSE };
    }
    if (profile?.email_marketing_opt_out)
        return { action: 'suppress', reason: ABANDONED_CHECKOUT_SUPPRESSION_REASONS.OPT_OUT };
    if (CHECKRIDE_PREP_CHECKOUT_PURPOSES.includes(attempt.purpose) && profile?.checkride_prep_unlocked) {
        return { action: 'suppress', reason: ABANDONED_CHECKOUT_SUPPRESSION_REASONS.ALREADY_ENTITLED };
    }
    return { action: 'send' };
}
const NEW_MEMBER_ACTIVATION_SCHEDULE = [1, 3, 7];
const NEW_MEMBER_ACTIVATION_SINCE = Deno.env.get('NEW_MEMBER_ACTIVATION_SINCE');
const NEW_MEMBER_ACTIVATION_BACKFILL_DAYS = Number(Deno.env.get('NEW_MEMBER_ACTIVATION_BACKFILL_DAYS') ?? '0');
const TRAINING_STAGE_ACTION = {
    just_starting: { hash: 'ground-school', label: 'View Live Ground School', contextPhrase: "just getting started" },
    pre_solo: { hash: 'dashboard', label: "Answer Today's DPE Question", contextPhrase: "in pre-solo training" },
    cross_country: { hash: 'dashboard', label: "Answer Today's DPE Question", contextPhrase: "working on cross-country" },
    preparing_for_written: { hash: 'dashboard', label: "Answer Today's DPE Question", contextPhrase: "preparing for your written exam" },
    written_passed: { hash: 'dashboard', label: "Answer Today's DPE Question", contextPhrase: "past your written and moving toward your checkride" },
    checkride_preparation: { hash: 'dashboard', label: "Answer Today's DPE Question", contextPhrase: "getting into checkride prep" },
};
const DEFAULT_ACTIVATION_ACTION = { hash: 'dashboard', label: "Answer Today's DPE Question", contextPhrase: '' };
const FOCUS_AREA_LABEL = {
    airspace: 'Airspace', weather: 'Weather', aircraft_systems: 'Aircraft Systems', regulations: 'Regulations',
    performance: 'Performance', weight_balance: 'Weight & Balance', navigation: 'Navigation', adm: 'Aeronautical Decision-Making',
};
function activationCtaUrl(hash, emailNumber) {
    return `${PORTAL_LOGIN_URL}?dest=${hash}&utm_source=email&utm_medium=email&utm_campaign=new_member_activation&utm_content=welcome_${emailNumber}`;
}
function lifecycleCtaUrl(campaign, content, hash = '') {
    return `https://apexaviationtx.com/portal.html?utm_source=email&utm_medium=email&utm_campaign=${campaign}&utm_content=${content}${hash}`;
}
function isEligibleForActivationSequence(profile) {
    if (!NEW_MEMBER_ACTIVATION_SINCE)
        return false;
    const cutover = new Date(NEW_MEMBER_ACTIVATION_SINCE).getTime() - NEW_MEMBER_ACTIVATION_BACKFILL_DAYS * 86400000;
    if (new Date(profile.created_at).getTime() < cutover)
        return false;
    const daysSinceSignup = (Date.now() - new Date(profile.created_at).getTime()) / 86400000;
    return daysSinceSignup <= ENGAGEMENT_NUDGE_STALE_CEILING_DAYS;
}
const CHECKRIDE_TIMING_CLAUSE = {
    within_14_days: " and that your checkride's coming up fast",
    within_30_days: " and that your checkride's coming up soon",
    within_60_days: " and that you're working toward your checkride",
    more_than_60_days: " and that you've got some runway before your checkride",
};
const WEAK_AREA_CONTENT = {
    eligibility: { subject: "Don't Let Paperwork Delay Your Checkride", body: 'Missing documents or required endorsements can delay your checkride. A quick review of Eligibility &amp; Documents now can help you catch issues early.' },
    airworthiness: { subject: 'The ARROW Documents DPEs Check First', body: 'Examiners commonly ask you to physically produce ARROW documents in the aircraft — not just recite the acronym. A few minutes reviewing Airworthiness pays off fast.' },
    privileges: { subject: 'The Pro Rata Rule Worth a Second Look', body: "Precision matters in Privileges &amp; Limitations — examiners probe the edges of what a private pilot can and can't do. Worth another pass." },
    airspace: { subject: 'Class Bravo Scenarios That Trip Up Applicants', body: "Confusing Class B's clearance requirement with Class C/D's communication requirement is one of the most common real deviations — and a common oral exam trap." },
    weather: { subject: '5 Weather Questions Students Miss Most', body: 'METAR decoding, AIRMET vs. SIGMET, and icing conditions come up in most oral exams. A quick weather review goes a long way.' },
    performance: { subject: 'Why DPEs Ask About Aft CG', body: 'Weight and balance questions test more than arithmetic — examiners want to see you connect CG location to stall speed and control authority.' },
    aeromedical: { subject: 'The IMSAFE Check Worth Revisiting', body: 'Aeromedical Factors is one of the most personal, judgment-based sections of the exam. Worth revisiting before checkride day.' },
    crosscountry: { subject: "The Four C's That Save a Lost Pilot", body: "Cross-Country Planning ties together everything else in the guide — and it's often where the oral exam's scenario-based structure becomes most obvious." },
    emergency: { subject: "The 'Impossible Turn' Question DPEs Ask", body: 'Emergency Operations questions test whether calm, procedural thinking is already automatic for you. A quick review before checkride day is worth the time.' },
    adm: { subject: 'The ADM Framework Behind Every Go/No-Go Call', body: "Aeronautical Decision-Making questions probe how you'd actually apply a framework like PAVE or the 5 Hazardous Attitudes mid-flight, not just whether you can recite it. Worth reviewing before checkride day." },
    aerodynamics: { subject: 'The Aerodynamics Questions Behind the Maneuvers', body: 'Load factor in a turn, angle of attack vs. airspeed at the stall, adverse yaw — Aerodynamics questions test the theory behind maneuvers you already fly. A quick review connects the two.' },
    'aircraft-systems': { subject: "Know Your Aircraft's Systems Cold", body: "Aircraft Systems questions expect specifics about your training aircraft's electrical, fuel, and powerplant systems — not textbook generalities. Worth a targeted review." },
    'airport-operations': { subject: 'Traffic Pattern and Right-of-Way Questions', body: 'Airport Operations covers traffic pattern procedures, runway markings and lighting, and right-of-way at non-towered fields — the kind of practical knowledge DPEs probe with real scenarios.' },
};
const CATEGORY_LABELS = {
    eligibility: 'Eligibility & Documents', airworthiness: 'Airworthiness', privileges: 'Privileges & Limitations',
    airspace: 'Airspace', weather: 'Weather', performance: 'Performance', aeromedical: 'Aeromedical Factors',
    crosscountry: 'Cross-Country Planning', emergency: 'Emergency Operations',
    adm: 'Aeronautical Decision-Making', aerodynamics: 'Aerodynamics', 'aircraft-systems': 'Aircraft Systems',
    'airport-operations': 'Airport Operations',
};
const GLOBAL_SEND_SUCCESS_CAP = 10;
const GLOBAL_SEND_FAILURE_CAP = 10;
const MARKETING_RECIPIENT_COOLDOWN_SECONDS = 24 * 3600;
async function sendEmail(supabase, results, to, subject, contentHtml, options) {
    const invoke = async () => {
        try {
            return await supabase.functions.invoke('send-email', {
                body: { to, subject, html: template(contentHtml), ...(options?.replyTo ? { replyTo: options.replyTo } : {}) },
            });
        }
        catch (err) {
            return { error: err };
        }
    };
    if (options?.exemptFromGlobalCap)
        return await invoke();
    const budget = results.__sendBudget ?? (results.__sendBudget = { successes: 0, failures: 0 });
    if (budget.successes >= GLOBAL_SEND_SUCCESS_CAP) {
        results.global_send_cap_skips = (results.global_send_cap_skips || 0) + 1;
        return { error: { message: 'global send success cap reached this run (recovery safeguard, not a provider failure)', code: 'GLOBAL_SEND_CAP' } };
    }
    if (budget.failures >= GLOBAL_SEND_FAILURE_CAP) {
        results.global_send_failure_cap_skips = (results.global_send_failure_cap_skips || 0) + 1;
        return { error: { message: 'global send failure cap reached this run -- provider may be down, halting further attempts', code: 'GLOBAL_SEND_FAILURE_CAP' } };
    }
    if (options?.marketingRecipientCap) {
        const { data: claimed, error: claimError } = await supabase.rpc('claim_marketing_recipient_slot', {
            p_email: to, p_cooldown_seconds: MARKETING_RECIPIENT_COOLDOWN_SECONDS,
        });
        if (claimError) {
            results.marketing_recipient_cap_check_failures = (results.marketing_recipient_cap_check_failures || 0) + 1;
            return { error: { message: `marketing recipient cooldown check failed: ${claimError.message}`, code: 'MARKETING_RECIPIENT_CAP_CHECK_FAILED' } };
        }
        if (!claimed) {
            results.marketing_recipient_cap_skips = (results.marketing_recipient_cap_skips || 0) + 1;
            return { error: { message: 'recipient already received a marketing email within the last 24 hours', code: 'MARKETING_RECIPIENT_CAP' } };
        }
    }
    const res = await invoke();
    if (res?.error)
        budget.failures++;
    else
        budget.successes++;
    return res;
}
async function markMilestoneSent(supabase, profileId, type) {
    await supabase.from('portal_events').insert({ profile_id: profileId, event_type: type });
    await supabase.from('portal_email_log').insert({ profile_id: profileId, email_type: type });
}
async function hasMilestoneFired(supabase, profileId, type) {
    const { data } = await supabase.from('portal_events').select('id').eq('profile_id', profileId).eq('event_type', type).limit(1);
    return !!(data && data.length);
}
async function claimMilestoneEmail(supabase, profileId, key) {
    const { error } = await supabase.from('portal_milestone_emails').insert({ profile_id: profileId, milestone_key: key });
    return !error;
}
async function daysSinceLastEmail(supabase, profileId, type) {
    const { data } = await supabase
        .from('portal_email_log')
        .select('sent_at')
        .eq('profile_id', profileId)
        .eq('email_type', type)
        .order('sent_at', { ascending: false })
        .limit(1);
    if (!data || !data.length)
        return Infinity;
    return (Date.now() - new Date(data[0].sent_at).getTime()) / 86400000;
}
async function daysSinceLastMeaningfulActivity(supabase, profileId) {
    const [q, s, p, a] = await Promise.all([
        supabase.from('portal_question_progress').select('updated_at').eq('profile_id', profileId).or('answered_count.gt.0,completed.eq.true').order('updated_at', { ascending: false }).limit(1),
        supabase.from('portal_scenario_progress').select('updated_at').eq('profile_id', profileId).eq('completed', true).order('updated_at', { ascending: false }).limit(1),
        supabase.from('portal_practice_attempts').select('started_at').eq('profile_id', profileId).order('started_at', { ascending: false }).limit(1),
        supabase.from('ai_dpe_sessions').select('started_at').eq('profile_id', profileId).order('started_at', { ascending: false }).limit(1),
    ]);
    const timestamps = [q.data?.[0]?.updated_at, s.data?.[0]?.updated_at, p.data?.[0]?.started_at, a.data?.[0]?.started_at]
        .filter(Boolean).map((t) => new Date(t).getTime());
    if (!timestamps.length)
        return Infinity;
    return (Date.now() - Math.max(...timestamps)) / 86400000;
}
function emailTemplateReactivationInactive(firstName) {
    return emailHeadline(`Pick up where you left off, ${firstName}.`) +
        emailParagraph('Start with one DPE question — it only takes a minute, and today\'s question is free for every member.') +
        emailButton("Answer Today's Question →", lifecycleCtaUrl('reactivation', 'reactivation_inactive'));
}
async function processReactivationInactive(supabase, profile, results) {
    const daysInactive = await daysSinceLastMeaningfulActivity(supabase, profile.id);
    if (daysInactive < REACTIVATION_INACTIVE_TRIGGER_DAYS)
        return;
    if (daysInactive > ENGAGEMENT_NUDGE_STALE_CEILING_DAYS)
        return;
    if ((await daysSinceLastEmail(supabase, profile.id, 'reactivation_inactive')) < REACTIVATION_INACTIVE_THROTTLE_DAYS)
        return;
    if ((await daysSinceLastEmail(supabase, profile.id, 'inactivity_7day')) < INACTIVITY_COORDINATION_GAP_DAYS)
        return;
    const res = await sendEmail(supabase, results, profile.email, 'Pick up where you left off', emailTemplateReactivationInactive((profile.full_name || 'there').split(' ')[0]), { marketingRecipientCap: true });
    if (res?.error) {
        results.errors.push(`reactivation_inactive:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
        return;
    }
    await supabase.from('portal_email_log').insert({ profile_id: profile.id, email_type: 'reactivation_inactive' });
    results.reactivation_inactive++;
}
function emailTemplateWeeklyProgress(stats) {
    const topicLine = stats.strongest
        ? `<p style="color:#1F2937;font-size:15px;line-height:1.7;">Strongest: <strong style="color:#0B1F3A">${stats.strongest}</strong>` +
            (stats.weakest && stats.weakest !== stats.strongest ? ` &nbsp;·&nbsp; Focus next: <strong style="color:#0B1F3A">${stats.weakest}</strong>` : '') + '</p>'
        : '';
    return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Your Apex Weekly Training Report</h2>' +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">${stats.questions} question${stats.questions === 1 ? '' : 's'} answered · ${stats.days} training day${stats.days === 1 ? '' : 's'} · ${stats.scenarios} scenario${stats.scenarios === 1 ? '' : 's'} · ${stats.aiDpe} AI DPE session${stats.aiDpe === 1 ? '' : 's'}</p>` +
        topicLine +
        `<a href="${lifecycleCtaUrl('weekly_progress', 'weekly_progress')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Continue Training →</a>`;
}
async function processWeeklyProgress(supabase, profile, allQuestions, categoryIds, results) {
    if ((await daysSinceLastEmail(supabase, profile.id, 'weekly_progress')) < WEEKLY_PROGRESS_THROTTLE_DAYS)
        return;
    const weekAgoIso = new Date(Date.now() - 6 * 86400000).toISOString();
    const [qRes, sRes, pRes, aRes] = await Promise.all([
        supabase.from('portal_question_progress').select('updated_at').eq('profile_id', profile.id).or('answered_count.gt.0,completed.eq.true').gte('updated_at', weekAgoIso),
        supabase.from('portal_scenario_progress').select('updated_at').eq('profile_id', profile.id).eq('completed', true).gte('updated_at', weekAgoIso),
        supabase.from('portal_practice_attempts').select('started_at').eq('profile_id', profile.id).gte('started_at', weekAgoIso),
        supabase.from('ai_dpe_sessions').select('started_at').eq('profile_id', profile.id).gte('started_at', weekAgoIso),
    ]);
    const [studyRes] = await Promise.all([
        supabase.from('portal_study_activity').select('activity_date,seconds').eq('profile_id', profile.id).gte('activity_date', weekAgoIso.slice(0, 10)),
    ]);
    const questions = (qRes.data ?? []).length;
    const scenarios = (sRes.data ?? []).length;
    const aiDpe = (aRes.data ?? []).length;
    const days = new Set((studyRes.data ?? []).filter((r) => (r.seconds || 0) > 0).map((r) => r.activity_date)).size;
    if (questions === 0 && scenarios === 0 && aiDpe === 0 && days === 0)
        return;
    let strongest = null;
    let weakest = null;
    if (profile.checkride_prep_unlocked) {
        const sorted = await categoryCompletion(supabase, profile.id, allQuestions, categoryIds);
        if (sorted.length) {
            weakest = CATEGORY_LABELS[sorted[0].cat] || sorted[0].cat;
            strongest = CATEGORY_LABELS[sorted[sorted.length - 1].cat] || sorted[sorted.length - 1].cat;
        }
    }
    const res = await sendEmail(supabase, results, profile.email, 'Your Apex Weekly Training Report', emailTemplateWeeklyProgress({ questions, days, scenarios, aiDpe, strongest, weakest }), { marketingRecipientCap: true });
    if (res?.error) {
        results.errors.push(`weekly_progress:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
        return;
    }
    await supabase.from('portal_email_log').insert({ profile_id: profile.id, email_type: 'weekly_progress' });
    results.weekly_progress++;
}
function emailTemplate1FirstQuestion() {
    return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">First question, done.</h2>' +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">That\'s one down — and every one after this gets a little more familiar. Keep the momentum going.</p>' +
        `<a href="${lifecycleCtaUrl('milestone', 'first_question', '#dpe-library')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Keep Studying →</a>`;
}
function emailTemplateMilestone(threshold) {
    const copy = {
        25: "You're a quarter of the way to checkride-ready. The hardest part — starting — is behind you.",
        50: "Halfway there. Your ACS coverage is filling in and it shows.",
        75: "Three-quarters of the way to checkride-ready. Time to start tightening up your weakest areas.",
        90: "You are checkride-ready in every way that matters. Book a mock oral and go show a DPE what you know.",
    };
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">${threshold}% Checkride Ready</h2>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">${copy[threshold]}</p>` +
        `<a href="${lifecycleCtaUrl('milestone', 'milestone_' + threshold)}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">View Your Dashboard →</a>`;
}
function emailTemplateCheckrideModeDone() {
    return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Checkride Mode: complete</h2>' +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">You just simulated a real oral exam — 20 questions, no labels, no hints. That\'s exactly the kind of pressure practice that makes checkride day feel routine.</p>';
}
function emailTemplateInactivity(firstName) {
    return emailHeadline(`Still working toward your checkride, ${firstName}?`) +
        emailParagraph('It\'s been a week since your last visit to the portal. A few minutes of review keeps everything from going stale before checkride day.') +
        emailButton('Pick Up Where You Left Off →', lifecycleCtaUrl('inactivity', 'inactivity_7day'));
}
function daysNoun(n) {
    return n === 1 ? 'day' : 'days';
}
function emailTemplateCountdown(daysUntil) {
    const noun = daysNoun(daysUntil);
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">${daysUntil} ${noun} until your checkride</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Use the Weak Areas widget to spend your remaining study time where it counts most, and make sure your logbook and endorsements are squared away.</p>' +
        `<a href="${lifecycleCtaUrl('checkride_countdown', 'countdown_' + daysUntil, '#progress')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Review Your Progress →</a>`;
}
function emailTemplateRecoverySortie(firstName) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">${firstName}, your streak is on the line tonight</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">You missed a day and you\'re out of banked freezes — but your streak isn\'t broken yet. Answer 3 questions before midnight tonight and it carries forward like nothing happened.</p>' +
        `<a href="${lifecycleCtaUrl('streak_recovery', 'recovery_sortie', '#dpe-library')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Save My Streak →</a>`;
}
function emailTemplateGroundSchoolFollowUp(sessionTitle) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Thanks for coming to ${sessionTitle}</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Hope it was a good session. Keep the momentum going with the Checkride Prep System in your member portal, or grab a spot at the next ground school session while it\'s fresh.</p>' +
        `<a href="${lifecycleCtaUrl('ground_school', 'session_followup_sessions', '#ground-school')}" style="display:inline-block;margin-top:8px;margin-right:10px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">See Upcoming Sessions →</a>` +
        `<a href="${lifecycleCtaUrl('ground_school', 'session_followup_portal')}" style="display:inline-block;margin-top:8px;border:1.5px solid #0B1F3A;color:#0B1F3A;border-radius:0;padding:11px 21px;text-decoration:none;font-weight:700;font-size:14px;">Go to My Portal →</a>`;
}
const CHECKRIDE_TIMING_URGENCY = {
    within_14_days: 'Your checkride is coming up fast — this is exactly the window where the full system pays off most.',
    within_30_days: "With your checkride about a month out, now's a great time to lock in the full system.",
    within_60_days: '',
    more_than_60_days: 'Plenty of runway before your checkride — starting now means walking in over-prepared, not cramming later.',
    not_scheduled: "Haven't scheduled your checkride yet? No problem — plenty of students start the full system early to build confidence before picking a date.",
};
function checkrideUpsellSubject(day, pricing) {
    if (day === 1)
        return "Here's what's waiting in your Checkride Prep System";
    if (day === 3)
        return 'A question DPEs love to ask';
    if (day === 6)
        return 'Checkride oral prep, minus the guesswork';
    if (day === 7)
        return 'Still thinking about the Checkride Prep System?';
    if (day === 12)
        return 'What actually happens in the oral';
    if (day === 14)
        return 'Last look: the Checkride Prep System';
    if (day === 21)
        return 'Start before you have to cram';
    return "It'll be here whenever you're ready";
}
function emailTemplateCheckrideUpsell(day, pricing, timingBucket) {
    const price = '$' + Math.round(pricing.amount_cents / 100);
    const urgencyLine = CHECKRIDE_TIMING_URGENCY[timingBucket] || '';
    const urgencyParagraph = urgencyLine ? `<p style="color:#4B5563;font-size:14px;line-height:1.7;font-style:italic;">${urgencyLine}</p>` : '';
    const cta = (label) => `<a href="${lifecycleCtaUrl('checkride_upsell', 'upsell_day' + day, '#checkride-prep')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">${label}</a>`;
    if (day === 1) {
        const intro = '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Your free portal account already includes the "10 Questions DPEs Love to Ask" guide. The full Checkride Prep System adds a 300+ question DPE-style bank covering every ACS area of operation — each with a model answer, the common mistakes examiners watch for, and real-world context — plus scenario training, the Checkride Binder Builder, and progress tracking.</p>';
        return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Here\'s what\'s waiting for you</h2>' + intro + urgencyParagraph + cta('See What\'s Inside →');
    }
    if (day === 3) {
        return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">A question DPEs love to ask</h2>' +
            '<p style="color:#1F2937;font-size:15px;line-height:1.7;">"You want to split the cost of a cross-country flight with a friend who isn\'t a pilot. Is that legal for a private pilot to do?"</p>' +
            '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Most applicants know the pro rata rule exists — fewer can explain it precisely enough to satisfy a DPE\'s follow-up questions. That\'s exactly the gap the full Checkride Prep System closes: 300+ questions like this one, each with a model answer and the specific mistake examiners watch for.</p>' +
            urgencyParagraph + cta('Unlock the Full System →');
    }
    if (day === 6) {
        return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Checkride oral prep, minus the guesswork</h2>' +
            '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Most applicants prep by re-reading the same materials until it feels familiar — but a DPE isn\'t testing familiarity, they\'re testing whether you can explain it under pressure. The full Checkride Prep System is built around that gap: 300+ DPE-style questions, model answers, and the exact mistakes examiners watch for.</p>' +
            urgencyParagraph + cta(`Unlock for ${price} →`);
    }
    if (day === 7) {
        const heading = 'Still thinking about the Checkride Prep System?';
        const body = `300+ DPE-style questions, model answers, scenario training, the Checkride Binder Builder, and progress tracking — built to make oral exam day feel like a conversation, not an interrogation. Unlock it whenever you're ready.`;
        return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">${heading}</h2>` +
            `<p style="color:#1F2937;font-size:15px;line-height:1.7;">${body}</p>` +
            urgencyParagraph + cta(`Unlock for ${price} →`);
    }
    if (day === 12) {
        return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">What actually happens in the oral</h2>' +
            '<p style="color:#1F2937;font-size:15px;line-height:1.7;">A DPE rarely asks a question exactly the way a textbook phrases it — they adapt it to a scenario and follow up on whatever you say. The full Checkride Prep System trains for that directly: real DPE-style questions, model answers, and the follow-ups examiners actually ask.</p>' +
            urgencyParagraph + cta(`Unlock for ${price} →`);
    }
    if (day === 14) {
        return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Last look: the Checkride Prep System</h2>' +
            '<p style="color:#1F2937;font-size:15px;line-height:1.7;">No pressure — the free guide is yours either way. But if your checkride is getting closer, the full 300+ question Checkride Prep System (DPE insight, scenario training, the Checkride Binder Builder, progress tracking) is one click away whenever you want it.</p>' +
            urgencyParagraph + cta(`Unlock for ${price} →`);
    }
    if (day === 21) {
        return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Start before you have to cram</h2>' +
            '<p style="color:#1F2937;font-size:15px;line-height:1.7;">The students who feel calmest on checkride day usually started their oral prep well before it felt urgent. The full Checkride Prep System is there whenever you\'re ready — 300+ questions, model answers, scenario training, and the Checkride Binder Builder, at your own pace.</p>' +
            urgencyParagraph + cta(`Unlock for ${price} →`);
    }
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">It'll be here whenever you're ready</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">The free guide is yours either way. Whenever you do lock in a checkride date, the full Checkride Prep System (300+ DPE-style questions, model answers, scenario training, the Checkride Binder Builder, progress tracking) will be right where you left it.</p>' +
        urgencyParagraph + cta(`Unlock for ${price} →`);
}
async function computeReadinessScore(supabase, profileId, questions, categoryIds) {
    const [{ data: qProgress }, { data: sProgress }, { data: activity }] = await Promise.all([
        supabase.from('portal_question_progress').select('question_id,completed').eq('profile_id', profileId),
        supabase.from('portal_scenario_progress').select('scenario_id,completed').eq('profile_id', profileId),
        supabase.from('portal_study_activity').select('activity_date,seconds').eq('profile_id', profileId),
    ]);
    const studiedQuestionIds = new Set((qProgress ?? []).filter((r) => r.completed).map((r) => r.question_id));
    const studiedScenarioIds = new Set((sProgress ?? []).filter((r) => r.completed).map((r) => r.scenario_id));
    const scenarioQuestions = questions.filter(q => q.is_scenario);
    const qPct = questions.length ? questions.filter(q => studiedQuestionIds.has(q.id)).length / questions.length : 0;
    const sPct = scenarioQuestions.length ? scenarioQuestions.filter(q => studiedScenarioIds.has('scenario-' + q.id)).length / scenarioQuestions.length : 0;
    const acsCoverage = categoryIds.length
        ? categoryIds.reduce((sum, cat) => {
            const items = questions.filter(q => q.category === cat);
            if (!items.length)
                return sum;
            const done = items.filter(q => studiedQuestionIds.has(q.id)).length;
            return sum + done / items.length;
        }, 0) / categoryIds.length
        : 0;
    const dates = Array.from(new Set((activity ?? []).map((r) => r.activity_date))).sort();
    const dateSet = new Set(dates);
    let current = 0;
    const cursor = new Date();
    cursor.setUTCHours(0, 0, 0, 0);
    const pad = (n) => (n < 10 ? '0' + n : '' + n);
    const toStr = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    if (!dateSet.has(toStr(cursor)))
        cursor.setUTCDate(cursor.getUTCDate() - 1);
    while (dateSet.has(toStr(cursor))) {
        current++;
        cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    const consistency = Math.min(current / 14, 1);
    const totalSeconds = (activity ?? []).reduce((sum, r) => sum + (r.seconds || 0), 0);
    const timePct = Math.min(totalSeconds / STUDY_SECONDS_TARGET, 1);
    const score = Math.round(100 * (0.30 * qPct + 0.20 * sPct + 0.25 * acsCoverage + 0.15 * consistency + 0.10 * timePct));
    return Math.max(0, Math.min(100, score));
}
async function categoryCompletion(supabase, profileId, questions, categoryIds) {
    const { data: qProgress } = await supabase.from('portal_question_progress').select('question_id,completed').eq('profile_id', profileId);
    const studiedQuestionIds = new Set((qProgress ?? []).filter((r) => r.completed).map((r) => r.question_id));
    return categoryIds.map(cat => {
        const items = questions.filter(q => q.category === cat);
        const pct = items.length ? items.filter(q => studiedQuestionIds.has(q.id)).length / items.length : 0;
        return { cat, pct };
    }).sort((a, b) => a.pct - b.pct);
}
async function processInactivity(supabase, profile, results) {
    const lastActive = profile.portal_last_active_at || profile.created_at;
    const daysInactive = (Date.now() - new Date(lastActive).getTime()) / 86400000;
    if (daysInactive < INACTIVITY_TRIGGER_DAYS)
        return;
    if (daysInactive > ENGAGEMENT_NUDGE_STALE_CEILING_DAYS)
        return;
    if ((await daysSinceLastEmail(supabase, profile.id, 'inactivity_7day')) < INACTIVITY_THROTTLE_DAYS)
        return;
    if ((await daysSinceLastEmail(supabase, profile.id, 'reactivation_inactive')) < INACTIVITY_COORDINATION_GAP_DAYS)
        return;
    const res = await sendEmail(supabase, results, profile.email, "We miss you at Apex Advantage", emailTemplateInactivity((profile.full_name || 'there').split(' ')[0]), { marketingRecipientCap: true });
    if (res?.error) {
        results.errors.push(`inactivity_7day:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
        return;
    }
    await supabase.from('portal_email_log').insert({ profile_id: profile.id, email_type: 'inactivity_7day' });
    results.inactivity++;
}
async function processSevenDayActive(supabase, profile, results) {
    const daysSinceCreated = (Date.now() - new Date(profile.created_at).getTime()) / 86400000;
    if (daysSinceCreated < 7)
        return;
    if (await hasMilestoneFired(supabase, profile.id, 'seven_day_active_user'))
        return;
    const lastActive = profile.portal_last_active_at || profile.created_at;
    const daysInactive = (Date.now() - new Date(lastActive).getTime()) / 86400000;
    if (daysInactive > 3)
        return;
    await supabase.from('portal_events').insert({ profile_id: profile.id, event_type: 'seven_day_active_user' });
    await supabase.from('analytics_events').insert({ event_name: 'seven_day_active_user', profile_id: profile.id, properties: {} });
    results.seven_day_active++;
}
async function processFirstQuestionMilestone(supabase, profile, results) {
    const { data: qProgress } = await supabase.from('portal_question_progress').select('id').eq('profile_id', profile.id).eq('completed', true).limit(1);
    if (!qProgress || !qProgress.length)
        return;
    if (!(await claimMilestoneEmail(supabase, profile.id, 'first_question_completed')))
        return;
    const res = await sendEmail(supabase, results, profile.email, 'You completed your first question', emailTemplate1FirstQuestion());
    if (res?.error) {
        await supabase.from('portal_milestone_emails').delete().eq('profile_id', profile.id).eq('milestone_key', 'first_question_completed');
        results.errors.push(`first_question_completed:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
        return;
    }
    await markMilestoneSent(supabase, profile.id, 'first_question_completed');
    results.first_question++;
}
async function processMilestones(supabase, profile, questions, categoryIds, results) {
    const score = await computeReadinessScore(supabase, profile.id, questions, categoryIds);
    for (const threshold of [...READINESS_THRESHOLDS].reverse()) {
        if (score < threshold)
            continue;
        const key = 'readiness_' + threshold;
        if (!(await claimMilestoneEmail(supabase, profile.id, key)))
            continue;
        const res = await sendEmail(supabase, results, profile.email, `${score}% Checkride Ready`, emailTemplateMilestone(threshold));
        if (res?.error) {
            await supabase.from('portal_milestone_emails').delete().eq('profile_id', profile.id).eq('milestone_key', key);
            results.errors.push(`${key}:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
            break;
        }
        await markMilestoneSent(supabase, profile.id, key);
        results.readiness++;
        break;
    }
    const { data: checkrideAttempts } = await supabase
        .from('portal_practice_attempts')
        .select('id').eq('profile_id', profile.id).eq('mode', 'checkride').not('completed_at', 'is', null).limit(1);
    if (checkrideAttempts && checkrideAttempts.length && (await claimMilestoneEmail(supabase, profile.id, 'checkride_mode_completed_email'))) {
        const res = await sendEmail(supabase, results, profile.email, 'Checkride Mode: complete', emailTemplateCheckrideModeDone());
        if (res?.error) {
            await supabase.from('portal_milestone_emails').delete().eq('profile_id', profile.id).eq('milestone_key', 'checkride_mode_completed_email');
            results.errors.push(`checkride_mode_completed_email:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
        }
        else {
            await markMilestoneSent(supabase, profile.id, 'checkride_mode_completed_email');
            results.checkride_mode++;
        }
    }
}
async function processWeakArea(supabase, profile, questions, categoryIds, results) {
    const ranked = await categoryCompletion(supabase, profile.id, questions, categoryIds);
    const weakest = ranked[0];
    if (!weakest || weakest.pct >= 1)
        return;
    const content = WEAK_AREA_CONTENT[weakest.cat];
    if (!content)
        return;
    const emailType = 'weak_area_' + weakest.cat;
    if ((await daysSinceLastEmail(supabase, profile.id, emailType)) < WEAK_AREA_THROTTLE_DAYS)
        return;
    const html = `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">${content.subject}</h2>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">${content.body}</p>` +
        `<a href="${lifecycleCtaUrl('weak_area', 'weak_area_' + weakest.cat, '#dpe-library')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Review ${CATEGORY_LABELS[weakest.cat] || weakest.cat} →</a>`;
    const { data: logRow, error: logError } = await supabase.from('portal_email_log').insert({ profile_id: profile.id, email_type: emailType }).select('id').single();
    if (logError) {
        if (logError.code !== '23505')
            results.errors.push(`weak_area_log:${profile.id}:${logError.message}`);
        return;
    }
    const res = await sendEmail(supabase, results, profile.email, content.subject, html, { marketingRecipientCap: true });
    if (res?.error) {
        if (logRow?.id)
            await supabase.from('portal_email_log').delete().eq('id', logRow.id);
        results.errors.push(`weak_area:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
        return;
    }
    results.weak_area++;
}
function localDateString(date, timeZone) {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
async function processCountdown(supabase, profile, results) {
    const { data } = await supabase.from('portal_checkride_date').select('checkride_date').eq('profile_id', profile.id).maybeSingle();
    if (!data)
        return;
    let todayStr;
    try {
        todayStr = localDateString(new Date(), profile.timezone || 'UTC');
    }
    catch {
        todayStr = localDateString(new Date(), 'UTC');
    }
    const today = new Date(todayStr + 'T00:00:00Z');
    const checkride = new Date(data.checkride_date + 'T00:00:00Z');
    const daysUntil = Math.round((checkride.getTime() - today.getTime()) / 86400000);
    if (daysUntil < 0)
        return;
    for (const threshold of COUNTDOWN_DAYS) {
        if (daysUntil > threshold)
            continue;
        const emailType = 'checkride_countdown_' + threshold;
        if (await hasMilestoneFired(supabase, profile.id, emailType))
            continue;
        const res = await sendEmail(supabase, results, profile.email, `${threshold} ${daysNoun(threshold)} until your checkride`, emailTemplateCountdown(threshold));
        if (res?.error) {
            results.errors.push(`checkride_countdown_${threshold}:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
            return;
        }
        await markMilestoneSent(supabase, profile.id, emailType);
        results.countdown++;
        return;
    }
}
async function processCheckrideUpsell(supabase, profile, results) {
    if (profile.checkride_prep_unlocked)
        return;
    const daysSinceSignup = (Date.now() - new Date(profile.created_at).getTime()) / 86400000;
    if (isEligibleForActivationSequence(profile) && daysSinceSignup < 7) {
        const stillUnactivated = (await daysSinceLastMeaningfulActivity(supabase, profile.id)) === Infinity;
        if (stillUnactivated)
            return;
    }
    const timingBucket = profile.checkride_timing && CHECKRIDE_TIMING_SCHEDULES[profile.checkride_timing]
        ? profile.checkride_timing
        : DEFAULT_UPSELL_TIMING_BUCKET;
    const schedule = CHECKRIDE_TIMING_SCHEDULES[timingBucket];
    for (const day of [...schedule].reverse()) {
        if (daysSinceSignup < day)
            continue;
        const emailType = 'checkride_upsell_day' + day;
        if (await hasMilestoneFired(supabase, profile.id, emailType))
            continue;
        const { data: pricingRows, error: pricingError } = await supabase.rpc('get_checkride_prep_pricing', { p_profile_id: profile.id });
        if (pricingError)
            throw new Error(`get_checkride_prep_pricing failed for profile ${profile.id}: ${pricingError.message}`);
        const pricing = (pricingRows && pricingRows[0]) || { tier: 'standard', amount_cents: 2900, founding_seats_remaining: 0, launch_expires_at: null };
        const res = await sendEmail(supabase, results, profile.email, checkrideUpsellSubject(day, pricing), emailTemplateCheckrideUpsell(day, pricing, timingBucket), { marketingRecipientCap: true });
        if (res?.error) {
            results.errors.push(`checkride_upsell_day${day}:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
            return;
        }
        await markMilestoneSent(supabase, profile.id, emailType);
        for (const earlierDay of schedule) {
            if (earlierDay >= day)
                continue;
            const earlierType = 'checkride_upsell_day' + earlierDay;
            if (!(await hasMilestoneFired(supabase, profile.id, earlierType))) {
                await supabase.from('portal_events').insert({ profile_id: profile.id, event_type: earlierType });
            }
        }
        results.checkride_upsell++;
        return;
    }
}
async function processGroundSchoolFollowUps(supabase, results) {
    const cutoff = new Date(Date.now() - 45 * 86400000).toISOString();
    const { data: regs } = await supabase
        .from('ground_registrations')
        .select('id, email, profile_id, checked_out_at, session:ground_sessions(title), profile:profiles(email_marketing_opt_out)')
        .eq('attendance_status', 'completed')
        .gte('checked_out_at', cutoff);
    for (const reg of regs ?? []) {
        if (!reg.email)
            continue;
        if (reg.profile?.email_marketing_opt_out)
            continue;
        const emailType = 'ground_followup_' + reg.id;
        try {
            const { data: already } = await supabase.from('portal_email_log').select('id').eq('email_type', emailType).limit(1);
            if (already && already.length)
                continue;
            const sessionTitle = reg.session?.title || 'Ground School';
            const res = await sendEmail(supabase, results, reg.email, `Thanks for coming to ${sessionTitle}`, emailTemplateGroundSchoolFollowUp(sessionTitle));
            if (res?.error) {
                results.errors.push(`ground_followup:${reg.id}: send-email failed: ${res.error.message ?? res.error}`);
                continue;
            }
            await supabase.from('portal_email_log').insert({ profile_id: reg.profile_id, email_type: emailType });
            results.ground_followup++;
        }
        catch (err) {
            results.errors.push(`ground_registration ${reg.id}: ${err}`);
        }
    }
}
const PORTAL_LOGIN_URL = 'https://apexaviationtx.com/portal-login.html';
function emailTemplateAbandonedCheckridePrep(firstName) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Still want in, ${firstName}?</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Looks like you started unlocking the Checkride Prep System but didn\'t finish checkout. Nothing was charged — pick up right where you left off whenever you\'re ready.</p>' +
        '<ul style="color:#4B5563;font-size:13.5px;line-height:1.8;margin:0 0 18px;padding-left:20px;">' +
        '<li>300+ ACS-mapped DPE-style questions with model answers</li>' +
        '<li>AI DPE Practice — unlimited simulated oral exams</li>' +
        '<li>The Checkride Binder Builder, ACS Quick Reference, and progress tracking</li>' +
        '</ul>' +
        `<a href="${abandonedCheckoutCtaUrl('recovery_1')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Finish Unlocking →</a>`;
}
function emailTemplateAbandonedCheckridePrepFollowup(firstName, priceLabel, urgencyLine) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">One more thing, ${firstName}</h2>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">Your Checkride Prep unlock (${priceLabel}) is still waiting — nothing was charged, and it only takes a minute to finish.</p>` +
        (urgencyLine ? `<p style="color:#B45309;font-size:13.5px;font-weight:700;line-height:1.6;">${urgencyLine}</p>` : '') +
        '<p style="color:#6B7280;font-size:13px;line-height:1.6;">Covered by our 7-day guarantee — if it\'s not right for you, email us within 7 days of purchase for a full refund, no questions asked.</p>' +
        `<a href="${abandonedCheckoutCtaUrl('recovery_2')}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Finish Unlocking →</a>`;
}
function emailTemplateAbandonedGroundSchool(firstName) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Still want a seat, ${firstName}?</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Looks like you started registering for a live ground school session but didn\'t finish checkout. Nothing was charged — spots are first-come, first-served, so it\'s worth finishing up if you still want in.</p>' +
        `<a href="${PORTAL_LOGIN_URL}?dest=ground-school" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Finish Registering →</a>`;
}
function emailTemplateAbandonedMockOral(firstName) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Still want to book, ${firstName}?</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Looks like you started booking a Mock Oral but didn\'t finish checkout. Nothing was charged — pick up right where you left off whenever you\'re ready.</p>' +
        `<a href="${PORTAL_LOGIN_URL}?dest=mock-oral" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Finish Booking →</a>`;
}
const RA_CATEGORY_LABELS = {
    eligibility: 'Eligibility & Requirements', airworthiness: 'Airworthiness', weather: 'Weather',
    airspace: 'Airspace', performance: 'Performance', 'aircraft-systems': 'Aircraft Systems',
    aeromedical: 'Aeromedical & Human Factors', emergency: 'Emergency Operations',
};
const RA_TIMING_LABELS = {
    within_14_days: 'within 14 days', within_30_days: 'within 30 days', within_60_days: 'within 60 days',
    more_than_60_days: 'more than 60 days away', not_scheduled: 'not scheduled yet',
};
function raWeakCategories(categoryResults) {
    return Object.entries(categoryResults || {}).filter(([, ok]) => !ok).map(([cat]) => RA_CATEGORY_LABELS[cat] ?? cat);
}
function emailTemplateAssessmentDay1(firstName, score, level, weakCats) {
    const weakLine = weakCats.length
        ? `Your weakest area${weakCats.length > 1 ? 's were' : ' was'} ${weakCats.join(', ')}.`
        : 'You answered every question correctly — nice work.';
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Your Readiness Assessment result: ${score}%</h2>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">Hi ${firstName}, here's a recap of your free Checkride Readiness Assessment: <strong style="color:#0B1F3A;">${level}</strong>. ${weakLine}</p>` +
        `<a href="${PORTAL_LOGIN_URL}?view=signup&dest=checkride-prep" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Build My Complete Study Plan →</a>`;
}
function raLowCommitLine() {
    return `<p style="color:#6B7280;font-size:13px;line-height:1.6;margin-top:18px;">Not ready for the full system yet? <a href="${PORTAL_LOGIN_URL}?view=signup&dest=study-packs&utm_source=email&utm_medium=email&utm_campaign=readiness_followup" style="color:#0B1F3A;text-decoration:underline;">Try the $19 Airspace Mastery Study Pack first →</a></p>`;
}
function emailTemplateAssessmentDay3(firstName, weakCats) {
    const focus = weakCats.length ? weakCats[0] : 'the areas you missed';
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Quick gut check, ${firstName}</h2>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">If you had to sit your oral exam tomorrow, could you confidently explain ${focus} to a DPE — not just recall the fact, but explain why it matters and apply it to a real scenario? That gap between "I know it" and "I can explain it under pressure" is exactly what the full Checkride Prep System closes.</p>` +
        `<a href="${PORTAL_LOGIN_URL}?view=signup&dest=checkride-prep" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">See What's Included →</a>` +
        raLowCommitLine();
}
function emailTemplateAssessmentDay6(firstName, timingLabel) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Last look, ${firstName}</h2>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">You told us your checkride is ${timingLabel}. Whenever that is, the difference between scattered studying and a real plan is what actually shows up in the oral exam room. The Checkride Prep System gives you 300+ ACS-mapped questions, DPE-style scenarios, and an AI mock oral — built to close exactly the gaps your assessment turned up.</p>` +
        `<p style="color:#6B7280;font-size:13px;line-height:1.6;">Covered by our 7-day guarantee — not satisfied, email us for a full refund.</p>` +
        `<a href="${PORTAL_LOGIN_URL}?view=signup&dest=checkride-prep" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Build My Complete Study Plan →</a>` +
        raLowCommitLine();
}
const READINESS_FOLLOWUP_STALE_CEILING_DAYS = 30;
const READINESS_FOLLOWUP_MAX_SENDS_PER_RUN = 25;
function readinessFollowupStage(daysOld, sent) {
    if (daysOld > READINESS_FOLLOWUP_STALE_CEILING_DAYS)
        return null;
    if (daysOld >= 1 && daysOld < 3 && !sent.day1)
        return 'day1';
    if (daysOld >= 3 && daysOld < 6 && !sent.day3)
        return 'day3';
    if (daysOld >= 6 && !sent.day6)
        return 'day6';
    return null;
}
function readinessFollowupEmailContent(stage, firstName, lead, weakCats) {
    if (stage === 'day1') {
        return { subject: `Your Readiness Assessment result: ${lead.score}%`, html: emailTemplateAssessmentDay1(firstName, lead.score, lead.readiness_level, weakCats) };
    }
    if (stage === 'day3') {
        return { subject: 'Quick gut check before your checkride', html: emailTemplateAssessmentDay3(firstName, weakCats) };
    }
    return { subject: 'Last look at your Checkride Prep options', html: emailTemplateAssessmentDay6(firstName, RA_TIMING_LABELS[lead.checkride_timing] ?? 'coming up') };
}
async function processReadinessAssessmentFollowup(supabase, results) {
    const { data: leads } = await supabase
        .from('readiness_assessment_leads')
        .select('id, email, full_name, checkride_timing, score, readiness_level, category_results, created_at, email_day1_sent_at, email_day3_sent_at, email_day6_sent_at');
    let sentThisRun = 0;
    for (const lead of leads ?? []) {
        try {
            if (!lead.email)
                continue;
            const { data: existingProfile } = await supabase.from('profiles').select('id').ilike('email', escapeIlike(lead.email)).maybeSingle();
            if (existingProfile)
                continue;
            const daysOld = (Date.now() - new Date(lead.created_at).getTime()) / 86400000;
            const stage = readinessFollowupStage(daysOld, { day1: !!lead.email_day1_sent_at, day3: !!lead.email_day3_sent_at, day6: !!lead.email_day6_sent_at });
            if (!stage)
                continue;
            if (sentThisRun >= READINESS_FOLLOWUP_MAX_SENDS_PER_RUN) {
                results.readiness_assessment_followup_capped_skips = (results.readiness_assessment_followup_capped_skips || 0) + 1;
                continue;
            }
            const firstName = (lead.full_name || 'there').split(' ')[0];
            const weakCats = raWeakCategories(lead.category_results);
            const { subject, html } = readinessFollowupEmailContent(stage, firstName, lead, weakCats);
            const res = await sendEmail(supabase, results, lead.email, subject, html);
            if (res?.error) {
                results.errors.push(`readiness_assessment_followup ${stage} ${lead.id}: send-email failed: ${res.error.message ?? res.error}`);
                continue;
            }
            sentThisRun++;
            results.readiness_assessment_followup++;
            const { error: updateErr } = await supabase.from('readiness_assessment_leads').update({ [`email_${stage}_sent_at`]: new Date().toISOString() }).eq('id', lead.id);
            if (updateErr) {
                results.errors.push(`readiness_assessment_followup ${stage} ${lead.id}: sent_at update failed after a successful send (next run may resend): ${updateErr.message ?? updateErr}`);
            }
        }
        catch (err) {
            results.errors.push(`readiness_assessment_followup ${lead.id}: ${err}`);
        }
    }
}
const MOCK_ORAL_REMINDER_WINDOW_HOURS = 24;
function moTzAbbr(tz) {
    return { 'America/Chicago': 'CT', 'America/New_York': 'ET', 'America/Denver': 'MT', 'America/Los_Angeles': 'PT', 'UTC': 'UTC' }[tz] || tz;
}
async function processMockOralReminders(supabase, results) {
    const windowEnd = new Date(Date.now() + MOCK_ORAL_REMINDER_WINDOW_HOURS * 3600000);
    const { data: bookings } = await supabase
        .from('mock_oral_bookings')
        .select('id, full_name, email, meeting_url, reminder_sent_at, availability:mock_oral_availability(class_date, start_time, timezone)')
        .eq('status', 'confirmed')
        .is('reminder_sent_at', null);
    for (const b of bookings ?? []) {
        if (!b.email || !b.availability)
            continue;
        try {
            const startAt = new Date(`${b.availability.class_date}T${b.availability.start_time}`);
            if (startAt > windowEnd || startAt < new Date())
                continue;
            const when = startAt.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
            const tz = moTzAbbr(b.availability.timezone);
            const joinLine = b.meeting_url
                ? `<a href="${b.meeting_url}" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Join Instructions →</a>`
                : `<p style="color:#4B5563;font-size:13px;">Your join link will be available in your portal shortly before the session.</p>`;
            const { data: claimed, error: markError } = await supabase
                .from('mock_oral_bookings')
                .update({ reminder_sent_at: new Date().toISOString() })
                .eq('id', b.id)
                .is('reminder_sent_at', null)
                .select('id');
            if (markError) {
                results.errors.push(`mock_oral_reminder_mark:${b.id}:${markError.message}`);
                continue;
            }
            if (!claimed || !claimed.length)
                continue;
            const res = await sendEmail(supabase, results, b.email, 'Your Apex Mock Oral is tomorrow', template(`
          <h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">See you soon, ${b.full_name.split(' ')[0]}!</h2>
          <p style="color:#1F2937;font-size:15px;line-height:1.7;">Your Mock Oral is coming up: <strong style="color:#0B1F3A">${when} ${tz}</strong>.</p>
          ${joinLine}
          <p style="color:#4B5563;font-size:13px;line-height:1.7;margin-top:16px;">Have ready if applicable: your student pilot certificate and medical, your aircraft's POH/AFM, a current sectional or EFB, and your Knowledge Test Report.</p>
        `), { exemptFromGlobalCap: true });
            if (res?.error) {
                await supabase.from('mock_oral_bookings').update({ reminder_sent_at: null }).eq('id', b.id);
                results.errors.push(`mock_oral_reminder:${b.id}: send-email failed: ${res.error.message ?? res.error}`);
                continue;
            }
            results.mock_oral_reminder++;
        }
        catch (err) {
            results.errors.push(`mock_oral_reminder:${b.id}: ${err}`);
        }
    }
}
async function processAbandonedCheckouts(supabase, results) {
    const minAge = new Date(Date.now() - ABANDONED_CHECKOUT_MIN_HOURS * 3600000).toISOString();
    const maxAge = new Date(Date.now() - ABANDONED_CHECKOUT_MAX_DAYS * 86400000).toISOString();
    const { data: attempts } = await supabase
        .from('checkout_session_attempts')
        .select('id, purpose, email, profile_id, created_at')
        .is('completed_at', null)
        .is('recovery_email_sent_at', null)
        .is('recovery_suppressed_at', null)
        .lte('created_at', minAge)
        .gte('created_at', maxAge);
    for (const attempt of attempts ?? []) {
        results.abandoned_checkout_candidates = (results.abandoned_checkout_candidates || 0) + 1;
        try {
            let firstName = 'there';
            let profile = null;
            if (attempt.profile_id) {
                const { data } = await supabase.from('profiles').select('full_name,email_marketing_opt_out,checkride_prep_unlocked').eq('id', attempt.profile_id).maybeSingle();
                profile = data;
                if (profile?.full_name)
                    firstName = profile.full_name.split(' ')[0];
            }
            const decision = decideAbandonedCheckoutAction(attempt, profile);
            if (decision.action === 'skip') {
                continue;
            }
            if (decision.action === 'suppress') {
                const { data: claimed } = await supabase
                    .from('checkout_session_attempts')
                    .update({ recovery_suppressed_at: new Date().toISOString(), recovery_suppressed_reason: decision.reason })
                    .eq('id', attempt.id)
                    .is('recovery_suppressed_at', null)
                    .select('id');
                if (claimed && claimed.length) {
                    if (decision.reason === ABANDONED_CHECKOUT_SUPPRESSION_REASONS.OPT_OUT)
                        results.abandoned_checkout_suppressed_opt_out = (results.abandoned_checkout_suppressed_opt_out || 0) + 1;
                    else if (decision.reason === ABANDONED_CHECKOUT_SUPPRESSION_REASONS.ALREADY_ENTITLED)
                        results.abandoned_checkout_suppressed_entitled = (results.abandoned_checkout_suppressed_entitled || 0) + 1;
                }
                continue;
            }
            if (CHECKRIDE_PREP_CHECKOUT_PURPOSES.includes(attempt.purpose) && attempt.profile_id) {
                if (await hasCheckridePrepEntitlement(supabase, attempt.profile_id)) {
                    await supabase
                        .from('checkout_session_attempts')
                        .update({ recovery_suppressed_at: new Date().toISOString(), recovery_suppressed_reason: ABANDONED_CHECKOUT_SUPPRESSION_REASONS.ALREADY_ENTITLED_AT_SEND_TIME })
                        .eq('id', attempt.id)
                        .is('recovery_suppressed_at', null);
                    results.abandoned_checkout_suppressed_entitled = (results.abandoned_checkout_suppressed_entitled || 0) + 1;
                    continue;
                }
            }
            let subject;
            let html;
            if (CHECKRIDE_PREP_CHECKOUT_PURPOSES.includes(attempt.purpose)) {
                subject = 'You started unlocking Checkride Prep';
                html = emailTemplateAbandonedCheckridePrep(firstName);
            }
            else if (attempt.purpose === 'ground-school-registration') {
                subject = 'You started registering for ground school';
                html = emailTemplateAbandonedGroundSchool(firstName);
            }
            else {
                subject = 'You started booking a Mock Oral';
                html = emailTemplateAbandonedMockOral(firstName);
            }
            const { data: claimed, error: markError } = await supabase
                .from('checkout_session_attempts')
                .update({ recovery_email_sent_at: new Date().toISOString() })
                .eq('id', attempt.id)
                .is('recovery_email_sent_at', null)
                .select('id');
            if (markError) {
                results.errors.push(`abandoned_checkout_mark:${attempt.id}:${markError.message}`);
                continue;
            }
            if (!claimed || !claimed.length) {
                continue;
            }
            let res;
            try {
                res = await sendEmail(supabase, results, attempt.email, subject, html);
            }
            catch (sendErr) {
                res = { error: sendErr };
            }
            if (res?.error) {
                await supabase.from('checkout_session_attempts').update({ recovery_email_sent_at: null }).eq('id', attempt.id);
                results.abandoned_checkout_send_failures = (results.abandoned_checkout_send_failures || 0) + 1;
                results.errors.push(`abandoned_checkout_send:${attempt.id}: ${res.error.message ?? res.error}`);
                continue;
            }
            results.abandoned_checkout++;
            await supabase.from('analytics_events').insert({
                event_name: 'checkout_recovery_1_sent',
                profile_id: attempt.profile_id || null,
                properties: { purpose: attempt.purpose, recovery_sequence: 1 },
            });
            await supabase.from('analytics_events').insert({
                event_name: 'checkout_abandoned',
                profile_id: attempt.profile_id || null,
                properties: { purpose: attempt.purpose, checkout_step: 'abandoned' },
            });
        }
        catch (err) {
            results.errors.push(`abandoned_checkout:${attempt.id}: ${err}`);
        }
    }
}
async function processAbandonedCheckoutsFollowup(supabase, results) {
    const followupCutoff = new Date(Date.now() - ABANDONED_CHECKOUT_FOLLOWUP_HOURS * 3600000).toISOString();
    const { data: attempts } = await supabase
        .from('checkout_session_attempts')
        .select('id, purpose, email, profile_id, amount_cents')
        .is('completed_at', null)
        .is('recovery_email_2_sent_at', null)
        .is('recovery_suppressed_at', null)
        .not('recovery_email_sent_at', 'is', null)
        .lte('recovery_email_sent_at', followupCutoff)
        .in('purpose', CHECKRIDE_PREP_CHECKOUT_PURPOSES);
    for (const attempt of attempts ?? []) {
        results.abandoned_checkout_followup_candidates = (results.abandoned_checkout_followup_candidates || 0) + 1;
        if (!attempt.email)
            continue;
        try {
            let firstName = 'there';
            let optedOut = false;
            let alreadyEntitled = false;
            if (attempt.profile_id) {
                const { data: profile } = await supabase.from('profiles').select('full_name,email_marketing_opt_out,checkride_prep_unlocked').eq('id', attempt.profile_id).maybeSingle();
                if (profile?.full_name)
                    firstName = profile.full_name.split(' ')[0];
                optedOut = !!profile?.email_marketing_opt_out;
                alreadyEntitled = !!profile?.checkride_prep_unlocked;
            }
            if (optedOut || alreadyEntitled) {
                const { data: claimed } = await supabase
                    .from('checkout_session_attempts')
                    .update({
                    recovery_suppressed_at: new Date().toISOString(),
                    recovery_suppressed_reason: optedOut ? ABANDONED_CHECKOUT_SUPPRESSION_REASONS.OPT_OUT : ABANDONED_CHECKOUT_SUPPRESSION_REASONS.ALREADY_ENTITLED,
                })
                    .eq('id', attempt.id)
                    .is('recovery_suppressed_at', null)
                    .select('id');
                if (claimed && claimed.length) {
                    if (optedOut)
                        results.abandoned_checkout_suppressed_opt_out = (results.abandoned_checkout_suppressed_opt_out || 0) + 1;
                    else
                        results.abandoned_checkout_suppressed_entitled = (results.abandoned_checkout_suppressed_entitled || 0) + 1;
                }
                continue;
            }
            const { data: pricingRows } = await supabase.rpc('get_checkride_prep_pricing', { p_profile_id: attempt.profile_id || null });
            const pricing = (pricingRows && pricingRows[0]) || null;
            const priceLabel = pricing ? `$${Math.round(pricing.amount_cents / 100)}` : (attempt.amount_cents ? `$${Math.round(attempt.amount_cents / 100)}` : '$29');
            const urgencyLine = null;
            if (attempt.profile_id && await hasCheckridePrepEntitlement(supabase, attempt.profile_id)) {
                await supabase
                    .from('checkout_session_attempts')
                    .update({ recovery_suppressed_at: new Date().toISOString(), recovery_suppressed_reason: ABANDONED_CHECKOUT_SUPPRESSION_REASONS.ALREADY_ENTITLED_AT_SEND_TIME })
                    .eq('id', attempt.id)
                    .is('recovery_suppressed_at', null);
                results.abandoned_checkout_suppressed_entitled = (results.abandoned_checkout_suppressed_entitled || 0) + 1;
                continue;
            }
            const { data: claimed, error: markError } = await supabase
                .from('checkout_session_attempts')
                .update({ recovery_email_2_sent_at: new Date().toISOString() })
                .eq('id', attempt.id)
                .is('recovery_email_2_sent_at', null)
                .select('id');
            if (markError) {
                results.errors.push(`abandoned_checkout_followup_mark:${attempt.id}:${markError.message}`);
                continue;
            }
            if (!claimed || !claimed.length)
                continue;
            let res;
            try {
                res = await sendEmail(supabase, results, attempt.email, 'Still thinking it over?', emailTemplateAbandonedCheckridePrepFollowup(firstName, priceLabel, urgencyLine));
            }
            catch (sendErr) {
                res = { error: sendErr };
            }
            if (res?.error) {
                await supabase.from('checkout_session_attempts').update({ recovery_email_2_sent_at: null }).eq('id', attempt.id);
                results.abandoned_checkout_send_failures = (results.abandoned_checkout_send_failures || 0) + 1;
                results.errors.push(`abandoned_checkout_followup_send:${attempt.id}: ${res.error.message ?? res.error}`);
                continue;
            }
            results.abandoned_checkout_followup++;
            await supabase.from('analytics_events').insert({
                event_name: 'checkout_recovery_2_sent',
                profile_id: attempt.profile_id || null,
                properties: { purpose: attempt.purpose, recovery_sequence: 2 },
            });
        }
        catch (err) {
            results.errors.push(`abandoned_checkout_followup:${attempt.id}: ${err}`);
        }
    }
}
async function processRecoverySortieNotifications(supabase, results) {
    const { data: sorties } = await supabase
        .from('recovery_sorties')
        .select('id, profile_id, profile:profiles(email, full_name)')
        .is('used_at', null)
        .gt('expires_at', new Date().toISOString());
    for (const sortie of sorties ?? []) {
        const email = sortie.profile?.email;
        if (!email)
            continue;
        const emailType = 'recovery_sortie_' + sortie.id;
        try {
            const { data: already } = await supabase.from('portal_email_log').select('id').eq('email_type', emailType).limit(1);
            if (already && already.length)
                continue;
            const firstName = (sortie.profile?.full_name || 'there').split(' ')[0];
            const res = await sendEmail(supabase, results, email, 'Your streak is on the line tonight', emailTemplateRecoverySortie(firstName));
            if (res?.error) {
                results.errors.push(`recovery_sortie:${sortie.id}: send-email failed: ${res.error.message ?? res.error}`);
                continue;
            }
            await supabase.from('portal_email_log').insert({ profile_id: sortie.profile_id, email_type: emailType });
            results.recovery_sortie_notified++;
        }
        catch (err) {
            results.errors.push(`recovery_sortie ${sortie.id}: ${err}`);
        }
    }
}
function emailTemplateActivationDay1(firstName) {
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Quick one, ${firstName}</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Have you tried today\'s DPE question yet?</p>' +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">It takes about two minutes, and it\'s probably the easiest way to get value from Apex Advantage right away.</p>' +
        `<a href="${activationCtaUrl('dashboard', 2)}" style="display:inline-block;margin:12px 0 20px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:13px 24px;text-decoration:none;font-weight:700;font-size:14px;">Answer Today's Question →</a>` +
        '<p style="color:#4B5563;font-size:13px;line-height:1.6;">That\'s it.</p>' +
        '<p style="color:#4B5563;font-size:13px;line-height:1.6;">— Andrew</p>';
}
function emailTemplateActivationDay3(firstName, action, focusLabel, upsellSentence) {
    const stageLine = action.contextPhrase
        ? `<p style="color:#1F2937;font-size:15px;line-height:1.7;">You mentioned you're ${action.contextPhrase}.</p>`
        : '';
    const focusLine = focusLabel
        ? `<p style="color:#1F2937;font-size:15px;line-height:1.7;">You also told us ${focusLabel} is one of the areas you want to work on — that's worth starting with.</p>`
        : '';
    const upsellLine = upsellSentence ? `<p style="color:#4B5563;font-size:13px;line-height:1.6;">${upsellSentence}</p>` : '';
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">This might be useful for where you are in training</h2>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">Hi ${firstName}, Andrew here again.</p>` +
        stageLine + focusLine +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">I'd start here:</p>` +
        `<a href="${activationCtaUrl(action.hash, 3)}" style="display:inline-block;margin:12px 0 20px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:13px 24px;text-decoration:none;font-weight:700;font-size:14px;">${action.label} →</a>` +
        upsellLine;
}
function emailTemplateActivationDay7(firstName, action, upsellSentence) {
    const upsellLine = upsellSentence ? `<p style="color:#4B5563;font-size:13px;line-height:1.6;">${upsellSentence}</p>` : '';
    return `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Hi ${firstName}</h2>` +
        '<p style="color:#1F2937;font-size:15px;line-height:1.7;">You\'ve got an Apex Advantage account, but it looks like you haven\'t had a chance to use it yet.</p>' +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">If you want the easiest place to start, I'd do this:</p>` +
        `<a href="${activationCtaUrl(action.hash, 4)}" style="display:inline-block;margin:12px 0 20px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:13px 24px;text-decoration:none;font-weight:700;font-size:14px;">${action.label} →</a>` +
        upsellLine +
        '<p style="color:#4B5563;font-size:13px;line-height:1.6;">It\'ll take about 5 minutes.</p>' +
        '<p style="color:#4B5563;font-size:13px;line-height:1.6;">— Andrew</p>';
}
const EMAIL1_CATCHUP_GRACE_PERIOD_MINUTES = 10;
async function processActivationEmail1CatchUp(supabase, profile, results) {
    if (!isEligibleForActivationSequence(profile))
        return false;
    if (await hasMilestoneFired(supabase, profile.id, 'activation_email_1'))
        return false;
    const minutesSinceSignup = (Date.now() - new Date(profile.created_at).getTime()) / 60000;
    if (minutesSinceSignup < EMAIL1_CATCHUP_GRACE_PERIOD_MINUTES)
        return false;
    if ((await daysSinceLastMeaningfulActivity(supabase, profile.id)) < Infinity)
        return false;
    const firstName = (profile.full_name || 'there').split(' ')[0];
    const timingClause = profile.checkride_timing ? (CHECKRIDE_TIMING_CLAUSE[profile.checkride_timing] || '') : '';
    const upsellClause = profile.checkride_timing === 'within_14_days'
        ? '<p style="color:#4B5563;font-size:13px;line-height:1.6;">If your checkride is coming up, the full Checkride Prep System is there when you\'re ready.</p>'
        : '';
    const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: 'recovery',
        email: profile.email,
        options: { redirectTo: `${SITE_ORIGIN}/portal-reset-password.html?dest=dashboard&utm_source=email&utm_medium=email&utm_campaign=new_member_activation&utm_content=welcome_1` },
    });
    const actionLink = linkData?.properties?.action_link;
    if (linkError || !actionLink) {
        results.errors.push(`activation_email_1_catchup:${profile.id}: ${linkError?.message || 'no action_link'}`);
        return false;
    }
    const html = `<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Andrew here.</h2>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">I saw you just joined Apex Advantage${timingClause}.</p>` +
        `<p style="color:#1F2937;font-size:15px;line-height:1.7;">I'd start here: set your password, then answer today's oral exam question. It's free for every member and only takes a couple of minutes — the best way to start actually using the portal instead of just looking around.</p>` +
        `<a href="${actionLink}" style="display:inline-block;margin:12px 0 20px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:13px 24px;text-decoration:none;font-weight:700;font-size:14px;">Set Up My Account & Get Started →</a>` +
        upsellClause +
        '<p style="color:#4B5563;font-size:13px;line-height:1.6;">If you get stuck on anything, reply to this email.</p>' +
        '<p style="color:#4B5563;font-size:13px;line-height:1.6;">Blue skies,<br>Andrew</p>';
    const emailResult = await sendEmail(supabase, results, profile.email, `A good place to start, ${firstName}`, html, { replyTo: ACTIVATION_REPLY_TO, marketingRecipientCap: true });
    if (emailResult.error) {
        results.errors.push(`activation_email_1_catchup:${profile.id}: ${emailResult.error?.message || emailResult.error}`);
        return false;
    }
    await markMilestoneSent(supabase, profile.id, 'activation_email_1');
    await supabase.from('analytics_events').insert({
        event_name: 'activation_email_1_sent', profile_id: profile.id, properties: { checkride_timing: profile.checkride_timing || null, via: 'cron_catchup' },
    });
    results.activation_email_1_catchup++;
    return true;
}
async function processNewMemberActivation(supabase, profile, results) {
    if (!isEligibleForActivationSequence(profile))
        return;
    const daysInactive = await daysSinceLastMeaningfulActivity(supabase, profile.id);
    if (daysInactive < Infinity)
        return;
    const daysSinceSignup = (Date.now() - new Date(profile.created_at).getTime()) / 86400000;
    const action = (profile.training_stage && TRAINING_STAGE_ACTION[profile.training_stage]) || DEFAULT_ACTIVATION_ACTION;
    const focusLabel = profile.primary_focus_area ? FOCUS_AREA_LABEL[profile.primary_focus_area] || null : null;
    const firstName = (profile.full_name || 'there').split(' ')[0];
    const upsellSentence = profile.training_stage === 'checkride_preparation' && !profile.checkride_prep_unlocked
        ? "If your checkride is coming up, the full Checkride Prep System is there when you're ready."
        : '';
    for (const day of [...NEW_MEMBER_ACTIVATION_SCHEDULE].reverse()) {
        if (daysSinceSignup < day)
            continue;
        const emailType = 'new_member_activation_day' + day;
        if (await hasMilestoneFired(supabase, profile.id, emailType))
            continue;
        const emailNumber = NEW_MEMBER_ACTIVATION_SCHEDULE.indexOf(day) + 2;
        let subject;
        let html;
        let replyTo;
        if (day === 1) {
            subject = 'Quick question — have you tried this yet?';
            html = emailTemplateActivationDay1(firstName);
            replyTo = ACTIVATION_REPLY_TO;
        }
        else if (day === 3) {
            subject = 'This might be useful for where you are in training';
            html = emailTemplateActivationDay3(firstName, action, focusLabel, upsellSentence);
        }
        else {
            subject = "Still there? Here's an easy place to start";
            html = emailTemplateActivationDay7(firstName, action, upsellSentence);
        }
        const res = await sendEmail(supabase, results, profile.email, subject, html, { ...(replyTo ? { replyTo } : {}), marketingRecipientCap: true });
        if (res?.error) {
            results.errors.push(`${emailType}:${profile.id}: send-email failed: ${res.error.message ?? res.error}`);
            return;
        }
        await markMilestoneSent(supabase, profile.id, emailType);
        await supabase.from('analytics_events').insert({
            event_name: `activation_email_${emailNumber}_sent`, profile_id: profile.id,
            properties: { training_stage: profile.training_stage || null, primary_focus_area: profile.primary_focus_area || null },
        });
        for (const earlierDay of NEW_MEMBER_ACTIVATION_SCHEDULE) {
            if (earlierDay >= day)
                continue;
            const earlierType = 'new_member_activation_day' + earlierDay;
            if (!(await hasMilestoneFired(supabase, profile.id, earlierType))) {
                await supabase.from('portal_events').insert({ profile_id: profile.id, event_type: earlierType });
            }
        }
        results.new_member_activation++;
        return;
    }
}
const ACTIVATION_REPLY_TO = 'info@apexaviationtx.com';
serve(async (req) => {
    if (!CRON_SECRET) {
        console.error('LIFECYCLE_CRON_SECRET is not configured -- refusing to run lifecycle processing');
        return new Response('Server misconfigured', { status: 500 });
    }
    const cronSecretHeader = req.headers.get('X-Lifecycle-Cron-Secret') || '';
    if (cronSecretHeader !== CRON_SECRET) {
        return new Response('Unauthorized', { status: 401 });
    }
    const testRecipientHeader = req.headers.get('X-Lifecycle-Test-Recipient');
    if (testRecipientHeader !== null) {
        if (!LIFECYCLE_TEST_MODE_ENABLED) {
            return new Response(JSON.stringify({ mode: 'test_single_recipient', authorized: false, reason: 'test mode disabled' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
        }
        if (!LIFECYCLE_TEST_RECIPIENT_EMAIL) {
            console.error('LIFECYCLE_TEST_RECIPIENT_EMAIL is not configured -- refusing test-mode request');
            return new Response(JSON.stringify({ mode: 'test_single_recipient', authorized: false, reason: 'test recipient not configured' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
        }
        if (testRecipientHeader.trim().toLowerCase() !== LIFECYCLE_TEST_RECIPIENT_EMAIL.trim().toLowerCase()) {
            return new Response(JSON.stringify({ mode: 'test_single_recipient', authorized: false, reason: 'recipient not on allowlist' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
        }
        const testSupabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
        const { data: reserved, error: reservationError } = await testSupabase.rpc('lifecycle_test_reserve_send', {
            p_cooldown_seconds: LIFECYCLE_TEST_SEND_COOLDOWN_MS / 1000,
        });
        if (reservationError) {
            console.error('lifecycle_test_reserve_send failed:', reservationError.message);
            return new Response(JSON.stringify({ mode: 'test_single_recipient', authorized: true, executed: false, reason: 'reservation check failed -- refusing to send' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
        }
        if (!reserved) {
            return new Response(JSON.stringify({ mode: 'test_single_recipient', authorized: true, executed: false, reason: 'cooldown active -- a test send was already reserved recently' }), { status: 429, headers: { 'Content-Type': 'application/json' } });
        }
        const testSendResult = await sendEmail(testSupabase, {}, testRecipientHeader, '[Apex Lifecycle Test] This is an automated system test', emailHeadline('Lifecycle system test') +
            emailParagraph('This is an automated test message from the Apex Advantage lifecycle-email system. No action is needed -- it does not reflect your account, progress, or any real campaign activity.'), { exemptFromGlobalCap: true });
        const { error: auditLogError } = await testSupabase.from('lifecycle_test_sends').insert({
            provider_accepted: !testSendResult?.error,
            provider_error: testSendResult?.error ? String(testSendResult.error.message ?? testSendResult.error) : null,
        });
        if (auditLogError) {
            console.error('lifecycle_test_sends audit-log insert failed (send already attempted):', auditLogError.message);
        }
        console.log('lifecycle test-mode send attempted:', { provider_accepted: !testSendResult?.error });
        return new Response(JSON.stringify({
            mode: 'test_single_recipient', authorized: true, executed: true,
            provider_accepted: !testSendResult?.error,
            provider_error: testSendResult?.error ? String(testSendResult.error.message ?? testSendResult.error) : null,
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const results = {
        inactivity: 0, first_question: 0, readiness: 0, checkride_mode: 0, weak_area: 0, countdown: 0, checkride_upsell: 0, ground_followup: 0,
        abandoned_checkout: 0, abandoned_checkout_followup: 0,
        abandoned_checkout_candidates: 0, abandoned_checkout_followup_candidates: 0,
        abandoned_checkout_suppressed_opt_out: 0, abandoned_checkout_suppressed_entitled: 0, abandoned_checkout_send_failures: 0,
        seven_day_active: 0, readiness_assessment_followup: 0, recovery_sortie_notified: 0, reactivation_inactive: 0, weekly_progress: 0,
        new_member_activation: 0, activation_email_1_catchup: 0, mock_oral_reminder: 0, errors: [],
    };
    const [{ data: categories }, { data: questions }, { data: profiles }] = await Promise.all([
        supabase.from('dpe_categories').select('id').eq('exam_type', 'private_pilot'),
        supabase.from('dpe_questions').select('id,category,is_scenario').eq('exam_type', 'private_pilot'),
        supabase.from('profiles').select('id,email,full_name,checkride_prep_unlocked,created_at,portal_last_active_at,checkride_timing,training_stage,primary_focus_area,timezone,email_marketing_opt_out').order('id'),
    ]);
    const categoryIds = (categories ?? []).map((c) => c.id);
    const allQuestions = questions ?? [];
    // Reserve up to three existing send slots for urgent checkride-prep follow-ups.
    // Rotate eligible accounts daily to prevent permanent ID-order starvation.
    const rotationDay = Math.floor(Date.now() / 86400000);
    const rotatedProfiles = [...(profiles ?? [])].sort((a, b) => {
        const rank = (p) => p.checkride_timing === 'within_14_days' ? 0 : p.checkride_timing === 'within_30_days' ? 1 : 2;
        const priority = rank(a) - rank(b);
        if (priority) return priority;
        const hash = (p) => { let h = rotationDay; for (const ch of String(p.id)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0; return h >>> 0; };
        return hash(a) - hash(b);
    });
    results.urgent_upsell_attempted = 0;
    results.urgent_upsell_sent = 0;
    for (const profile of rotatedProfiles) {
        if (results.urgent_upsell_sent >= 3) break;
        if (results.__sendBudget?.successes >= GLOBAL_SEND_SUCCESS_CAP || results.__sendBudget?.failures >= GLOBAL_SEND_FAILURE_CAP) break;
        if (!profile.email || profile.email_marketing_opt_out || profile.checkride_prep_unlocked) continue;
        if (!['within_14_days', 'within_30_days'].includes(profile.checkride_timing)) continue;
        try {
            results.urgent_upsell_attempted++;
            const before = results.checkride_upsell;
            await processCheckrideUpsell(supabase, profile, results);
            if (results.checkride_upsell > before) results.urgent_upsell_sent++;
        } catch (err) { results.errors.push('urgent_checkride_upsell:' + profile.id + ': ' + err); }
    }
    await processGroundSchoolFollowUps(supabase, results);
    await processMockOralReminders(supabase, results);
    await processAbandonedCheckouts(supabase, results);
    await processAbandonedCheckoutsFollowup(supabase, results);
    await processReadinessAssessmentFollowup(supabase, results);
    for (const profile of rotatedProfiles) {
        const budget = results.__sendBudget;
        if (budget && (budget.successes >= GLOBAL_SEND_SUCCESS_CAP || budget.failures >= GLOBAL_SEND_FAILURE_CAP))
            break;
        if (!profile.email)
            continue;
        const marketingSuppressed = !!profile.email_marketing_opt_out;
        try {
            if (!marketingSuppressed) {
                await processInactivity(supabase, profile, results);
                await processReactivationInactive(supabase, profile, results);
                await processWeeklyProgress(supabase, profile, allQuestions, categoryIds, results);
            }
            await processSevenDayActive(supabase, profile, results);
            if (!marketingSuppressed) {
                const justCaughtUpEmail1 = await processActivationEmail1CatchUp(supabase, profile, results);
                if (!justCaughtUpEmail1)
                    await processNewMemberActivation(supabase, profile, results);
            }
            await processFirstQuestionMilestone(supabase, profile, results);
            if (profile.checkride_prep_unlocked) {
                await processMilestones(supabase, profile, allQuestions, categoryIds, results);
                if (!marketingSuppressed)
                    await processWeakArea(supabase, profile, allQuestions, categoryIds, results);
                await processCountdown(supabase, profile, results);
            }
            else if (!marketingSuppressed) {
                await processCheckrideUpsell(supabase, profile, results);
            }
        }
        catch (err) {
            results.errors.push(`${profile.id}: ${err}`);
        }
    }
    const { error: streakError } = await supabase.rpc('run_streak_maintenance');
    if (streakError)
        results.errors.push(`run_streak_maintenance: ${streakError.message}`);
    else
        await processRecoverySortieNotifications(supabase, results);
    const { error: missionError } = await supabase.rpc('refresh_mission_progress');
    if (missionError)
        results.errors.push(`refresh_mission_progress: ${missionError.message}`);
    return new Response(JSON.stringify(results), { headers: { 'Content-Type': 'application/json' } });
});
