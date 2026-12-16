# Inline styles are allowed: the drawings position things with style attributes. Scripts must come from the site, or carry the page's nonce.
Rails.application.configure do
  config.content_security_policy do |policy|
    policy.default_src :self
    policy.base_uri    :none
    policy.object_src  :none
    policy.img_src     :self, :data
    policy.script_src  :self
    policy.style_src   :self, :unsafe_inline
    policy.connect_src :self
    policy.worker_src  :self, :blob
    policy.frame_ancestors :none
    policy.form_action :self, "https://jokogames.com"
  end
  config.content_security_policy_nonce_generator = ->(_request) { SecureRandom.base64(16) }
  config.content_security_policy_nonce_directives = %w[script-src]
end
