# Sign-in with the Joko Games account: jokogames.com checks who the player is (JokoAccount), this app
# only remembers their number and name.
class SessionsController < ApplicationController
  def new
    attempt = JokoAccount.start(redirect_uri: auth_callback_url)
    session[:login] = attempt.secrets.merge("back" => back_path(params[:back]))
    redirect_to attempt.url, allow_other_host: true
  end

  def create
    login = session.delete(:login)
    if login.nil? || params[:code].blank? || !ActiveSupport::SecurityUtils.secure_compare(params[:state].to_s, login["state"])
      return redirect_to home_path, alert: t("account.failed")
    end

    claims = JokoAccount.finish(code: params[:code], redirect_uri: auth_callback_url, secrets: login)
    user = User.from_claims(claims)
    reset_session
    session[:user_id] = user.id
    redirect_to login["back"]
  rescue JokoAccount::Error => error
    logger.warn "Joko Games sign-in failed: #{error.message}"
    redirect_to home_path, alert: t("account.failed")
  end

  def destroy
    reset_session
    redirect_to home_path
  end

  # Forgets everything kept here about the player, and signs them out.
  def erase
    current_user&.destroy!
    reset_session
    redirect_to home_path, notice: t("account.erased")
  end

  private
    # Back to the page the visitor came from, only ever one of ours.
    def back_path(path)
      path.to_s.match?(%r{\A/time(/[a-z]+)?\z}) ? path : home_path
    end
end
