package view

// pageSignup — website account signup. Public marketing surface: no login
// required, form writes a customer record with source='website' for
// marketing attribution. Fires the generate_lead conversion event on success.
const pageSignup = `<section class="block">
  <div class="wrap" style="max-width:720px">
    <div class="eyebrow">ACCOUNT // SIGN UP</div>
    <h1 style="font-family:var(--display);color:var(--cream);font-size:clamp(2rem,6vw,3rem);margin:.4rem 0 .8rem">Create your <em>account.</em></h1>
    <p class="lead">Sign up online to request service, track visits, and get member pricing. No card required.</p>
  </div>
</section>

<section class="block alt">
  <div class="wrap" style="max-width:720px">
    <div class="form-panel">
      {{if .Success}}<div class="notice success">{{.Success}}</div>
        {{if eq .AnalyticsEvent "generate_lead"}}
        <script>
          if (window.gtag) {
            gtag('event', 'generate_lead', {
              'event_category': 'conversion',
              'event_label': 'Account Signup'
            });
          }
          if (window.fbq) {
            fbq('track', 'Lead', { 'content_name': 'Account Signup' });
          }
        </script>
        {{end}}
      {{end}}
      {{if .Errors}}<div class="notice error">
        <strong>Please fix the following:</strong>
        <ul>{{range .Errors}}<li>{{.}}</li>{{end}}</ul>
      </div>{{end}}

      <form method="post" action="/signup" class="form-stack">
        {{raw .Csrf}}
        <div class="field">
          <label for="name">Full name</label>
          <input type="text" id="name" name="name" required autocomplete="name" value="{{.OldName}}">
        </div>
        <div class="field">
          <label for="email">Email</label>
          <input type="email" id="email" name="email" required autocomplete="email" value="{{.OldEmail}}">
        </div>
        <div class="field">
          <label for="phone">Phone</label>
          <input type="tel" id="phone" name="phone" required autocomplete="tel" value="{{.OldPhone}}">
        </div>
        <div class="split" style="gap:.8rem">
          <div class="field">
            <label for="city">City</label>
            <input type="text" id="city" name="city" autocomplete="address-level2" value="{{.OldCity}}">
          </div>
          <div class="field">
            <label for="state">State</label>
            <input type="text" id="state" name="state" maxlength="2" placeholder="WA" autocomplete="address-level1" value="{{.OldState}}">
          </div>
        </div>
        <div class="field">
          <label for="zip">ZIP <span style="color:var(--khaki)">(optional)</span></label>
          <input type="text" id="zip" name="zip" maxlength="10" autocomplete="postal-code" value="{{.OldZip}}">
        </div>
        <div class="field">
          <label for="plan">Select your plan</label>
          <select id="plan" name="plan">
            <option value="gold">Gold — $79/mo (Recommended)</option>
            <option value="silver">Silver — $59/mo (Interior + Exterior)</option>
            <option value="bronze">Bronze — $49/mo (Exterior Only)</option>
            <option value="onetime">One-Time Service / Free Quote</option>
          </select>
        </div>
        <div class="field">
          <label for="pest">What pest is bugging you?</label>
          <select id="pest" name="pest">{{raw .PestOptions}}</select>
        </div>
        <div class="field">
          <label for="referral">Referral code (optional)</label>
          <input type="text" id="referral" name="referral_code" maxlength="40" autocomplete="off" value="{{.OldReferral}}">
          <p style="color:var(--khaki);font-size:.85rem;line-height:1.5;margin-top:.35rem">Saw us on social media or a friend sent you? Put the code here.</p>
        </div>
        <script>
        (function(){
          try {
            var p = new URLSearchParams(window.location.search).get("plan");
            var sel = document.getElementById("plan");
            if (p && sel && sel.querySelector("option[value="" + p + ""]")) sel.value = p;
          } catch(e){}
        })();
        </script>` + smsConsent + `
        <button type="submit" style="min-height:48px;background:var(--orange);color:var(--ink);border:0;padding:0 1.6rem;font-family:var(--display);text-transform:uppercase;cursor:pointer">Sign Up</button>
        <p style="color:var(--khaki);font-size:.8rem">Online accounts are coming soon. For now, call or message us and a real human will take care of you.</p>
      </form>
    </div>
  </div>
</section>`

func init() {
	RegisterPageTemplate("signup", pageSignup)
}
