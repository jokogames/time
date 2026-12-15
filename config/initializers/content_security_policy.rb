# Inline styles are allowed: the shared header script of jokogames.com adds a <style>, and the drawings
# position things with style attributes. Scripts must come from the site, or carry the page's nonce.
Rails.application.configure do
  config.content_security_policy do |policy|
    shared = config.x.joko_shared.start_with?("/") ? [] : [ "https://jokogames.com" ]
    policy.default_src :self
    policy.base_uri    :none
    policy.object_src  :none
    policy.img_src     :self, :data
    policy.script_src  :self, *shared
    policy.style_src   :self, :unsafe_inline, *shared
    policy.connect_src :self
    policy.worker_src  :self, :blob
    policy.frame_ancestors :none
    policy.form_action :self, "https://jokogames.com"
  end
  config.content_security_policy_nonce_generator = ->(_request) { SecureRandom.base64(16) }
  config.content_security_policy_nonce_directives = %w[script-src]
end
