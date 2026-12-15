require "net/http"

# Signs players in with their jokogames.com account: OpenID Connect, authorization code with PKCE, as
# a public client (listed in config/oauth_clients.yml of jokogames-com).
module JokoAccount
  class Error < StandardError; end

  Attempt = Data.define(:url, :secrets)

  CLIENT_ID = "time"

  module_function

  def issuer = ENV.fetch("OIDC_ISSUER", "https://jokogames.com")

  # Where to send the player, and what to remember until they come back.
  def start(redirect_uri:)
    secrets = { "state" => SecureRandom.urlsafe_base64(24), "nonce" => SecureRandom.urlsafe_base64(24),
                "verifier" => SecureRandom.urlsafe_base64(48) }
    challenge = Base64.urlsafe_encode64(Digest::SHA256.digest(secrets["verifier"]), padding: false)
    query = { client_id: CLIENT_ID, redirect_uri:, response_type: "code", scope: "openid profile",
              state: secrets["state"], nonce: secrets["nonce"],
              code_challenge: challenge, code_challenge_method: "S256" }
    Attempt.new(url: "#{issuer}/oauth/authorize?#{query.to_query}", secrets:)
  end

  # Trades the code for the player's ID token and returns its claims once checked.
  def finish(code:, redirect_uri:, secrets:)
    answer = request(Net::HTTP::Post, "/oauth/token",
      grant_type: "authorization_code", client_id: CLIENT_ID, code:, redirect_uri:, code_verifier: secrets["verifier"])
    claims = verify(answer.fetch("id_token"), request(Net::HTTP::Get, "/oauth/discovery/keys"))
    raise Error, "wrong nonce" unless claims["nonce"] == secrets["nonce"]
    claims
  rescue KeyError, JWT::DecodeError => error
    raise Error, error.message
  end

  def verify(token, keys)
    JWT.decode(token, nil, true, algorithms: [ "RS256" ], jwks: JWT::JWK::Set.new(keys),
      iss: issuer, verify_iss: true, aud: CLIENT_ID, verify_aud: true, required_claims: %w[sub exp]).first
  end

  def request(type, path, form = nil)
    uri = URI("#{issuer}#{path}")
    message = type.new(uri, "Accept" => "application/json")
    message.set_form_data(form) if form
    response = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https", open_timeout: 5, read_timeout: 10) { |http| http.request(message) }
    raise Error, "#{path} answered #{response.code}" unless response.is_a?(Net::HTTPSuccess)
    JSON.parse(response.body)
  rescue SystemCallError, SocketError, Timeout::Error, OpenSSL::SSL::SSLError, JSON::ParserError => error
    raise Error, "#{path}: #{error.message}"
  end
end
